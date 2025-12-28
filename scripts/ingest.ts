import "dotenv/config";

import fs from "node:fs";
import path from "node:path";
import { parse } from "csv-parse/sync";

import { chunkText } from "@/lib/chunking";
import { hashText8, normalizeText } from "@/lib/hashing";
import { embedTexts } from "@/lib/embeddings";
import { getPineconeIndex, DEFAULT_NAMESPACE } from "@/lib/pinecone";

type TedRow = {
  talk_id: string;
  title: string;
  speaker_1: string;
  published_date: string;
  url: string;
  transcript: string;
};

function loadCsv(csvPath: string): TedRow[] {
  const absPath = path.resolve(csvPath);
  if (!fs.existsSync(absPath)) throw new Error(`CSV file not found at ${absPath}`);

  const raw = fs.readFileSync(absPath, "utf-8");
  const records = parse(raw, { columns: true, skip_empty_lines: true });
  return records as TedRow[];
}

const CACHE_DIR = path.resolve("scripts/.cache");
const MANIFEST_PATH = path.join(CACHE_DIR, "manifest.json");

type Manifest = { chunks: Record<string, true> };

function ensureCacheDir() {
  if (!fs.existsSync(CACHE_DIR)) fs.mkdirSync(CACHE_DIR, { recursive: true });
}

function loadManifest(): Manifest {
  ensureCacheDir();
  if (!fs.existsSync(MANIFEST_PATH)) return { chunks: {} };
  return JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf-8"));
}

function saveManifest(manifest: Manifest) {
  ensureCacheDir();
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2));
}

// ASCII-safe ID (Pinecone requires ASCII)
function makeVectorId(talkId: string, chunkIndex: number, hash: string) {
  const base = `${String(talkId).trim()}:${chunkIndex}:${hash}`;
  // Keep only ASCII printable characters
  return base.replace(/[^\x20-\x7E]/g, "");
}

async function sleep(ms: number) {
  await new Promise((r) => setTimeout(r, ms));
}

async function withRetry<T>(label: string, fn: () => Promise<T>, maxAttempts = 5) {
  let attempt = 0;
  // simple exponential backoff
  while (true) {
    attempt += 1;
    try {
      return await fn();
    } catch (e: any) {
      const msg = String(e?.message ?? e);
      const last = attempt >= maxAttempts;
      console.error(`❌ ${label} failed (attempt ${attempt}/${maxAttempts}): ${msg}`);

      if (last) throw e;

      // backoff: 0.5s, 1s, 2s, 4s...
      const wait = 500 * Math.pow(2, attempt - 1);
      await sleep(wait);
    }
  }
}

async function main() {
  const csvPath =
    process.argv.find((a) => a.startsWith("--dataset="))?.split("=")[1] ??
    "./data/ted_talks_en.csv";

  console.log(`📄 Loading dataset from ${csvPath}`);
  const rows = loadCsv(csvPath);
  console.log(`✅ Loaded ${rows.length} TED talks`);

  // ✅ Option A: skip corrupted / shifted rows safely
  const cleanRows = rows.filter((r) => {
    const tid = String(r.talk_id ?? "").trim();
    const titleOk = String(r.title ?? "").trim().length > 0;
    const transcriptOk = String(r.transcript ?? "").trim().length > 0;
    const talkIdLooksValid = /^\d+$/.test(tid);
    return titleOk && transcriptOk && talkIdLooksValid;
  });

  console.log(
    `🧹 Clean rows for ingestion: ${cleanRows.length} (skipped ${rows.length - cleanRows.length})`
  );

  const manifest = loadManifest();
  const index = getPineconeIndex();

  // ===== TUNABLES (safe defaults) =====
  const EMBED_BATCH_SIZE = 16; // lower = safer for rate limits, higher = faster
  const UPSERT_BATCH_SIZE = 50; // Pinecone upserts are efficient in batches
  const SAVE_EVERY_NEW = 500;   // save manifest every N new chunks
  // ===================================

  let totalChunks = 0;
  let newChunks = 0;

  // In-memory buffers
  type Pending = {
    id: string;
    text: string;
    talkId: string;
    title: string;
    speaker1: string;
    publishedDate: string;
    url: string;
    chunkIndex: number;
    hash: string;
  };

  let pending: Pending[] = [];
  let vectors: Array<{
    id: string;
    values: number[];
    metadata: Record<string, any>;
  }> = [];

  let processedRows = 0;

  async function flushVectors() {
    if (vectors.length === 0) return;

    const batch = vectors.splice(0, UPSERT_BATCH_SIZE);

    console.log(`   [upsert] batch size=${batch.length}`);
    await withRetry("pinecone.upsert", async () => {
      await index.namespace(DEFAULT_NAMESPACE).upsert(batch);
    });

    // Mark as ingested *only after* successful upsert
    for (const v of batch) {
      const h = String(v.metadata?.hash ?? "");
      if (h) manifest.chunks[h] = true;
    }
  }

  async function flushEmbeddingsToVectors() {
    if (pending.length === 0) return;

    // Take up to EMBED_BATCH_SIZE
    const batch = pending.splice(0, EMBED_BATCH_SIZE);

    console.log(`   [embed] batch size=${batch.length}`);

    const texts = batch.map((p) => p.text);

    const embeds = await withRetry("embedTexts", async () => {
      return await embedTexts(texts);
    });

    // Convert to vectors
    for (let i = 0; i < batch.length; i++) {
      const p = batch[i];
      const embedding = embeds[i]?.embedding;

      if (!embedding || !Array.isArray(embedding)) {
        console.error(`⚠️ Missing embedding for talk=${p.talkId} chunk=${p.chunkIndex}. Skipping.`);
        continue;
      }

      vectors.push({
        id: p.id,
        values: embedding,
        metadata: {
          talk_id: p.talkId,
          title: p.title,
          speaker_1: p.speaker1,
          published_date: p.publishedDate,
          url: p.url,
          chunk_index: p.chunkIndex,
          text: p.text,
          hash: p.hash, // store hash so we can mark manifest after successful upsert
        },
      });

      newChunks += 1;
    }

    // Upsert as vectors buffer grows
    while (vectors.length >= UPSERT_BATCH_SIZE) {
      await flushVectors();
    }

    if (newChunks > 0 && newChunks % SAVE_EVERY_NEW === 0) {
      console.log(`💾 Saving manifest... newChunks=${newChunks}`);
      saveManifest(manifest);
    }
  }

  for (const row of cleanRows) {
    processedRows += 1;

    const chunks = chunkText(row.transcript);
    totalChunks += chunks.length;

    // Print a small progress heartbeat every 50 talks
    if (processedRows % 50 === 0) {
      console.log(
        `⏳ Progress: talks=${processedRows}/${cleanRows.length}, totalChunksSoFar=${totalChunks}, newChunksSoFar=${newChunks}`
      );
    }

    for (const [chunkIndex, c] of chunks.entries()) {
      const normalized = normalizeText(c.text);
      const hash = hashText8(normalized);

      if (manifest.chunks[hash]) continue;

      const id = makeVectorId(row.talk_id, chunkIndex, hash);

      pending.push({
        id,
        text: normalized, // embed normalized text (stable)
        talkId: String(row.talk_id),
        title: String(row.title ?? ""),
        speaker1: String(row.speaker_1 ?? ""),
        publishedDate: String(row.published_date ?? ""),
        url: String(row.url ?? ""),
        chunkIndex,
        hash,
      });

      // When we have enough pending → embed+queue vectors
      if (pending.length >= EMBED_BATCH_SIZE) {
        await flushEmbeddingsToVectors();
      }
    }
  }

  // Flush leftovers
  while (pending.length > 0) await flushEmbeddingsToVectors();
  while (vectors.length > 0) await flushVectors();

  saveManifest(manifest);

  console.log(`✅ DONE`);
  console.log(`🔹 Total chunks processed: ${totalChunks}`);
  console.log(`🆕 New chunks added (and upserted): ${newChunks}`);
  console.log(`📦 Manifest size: ${Object.keys(manifest.chunks).length}`);
}

main().catch((e) => {
  console.error("❌ ingest crashed:", e);
  process.exit(1);
});
