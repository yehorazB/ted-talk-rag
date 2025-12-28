import { NextResponse } from "next/server";
import { z } from "zod";

import { getEnv } from "@/lib/env";
import { embedTexts } from "@/lib/embeddings";
import { getPineconeIndex, DEFAULT_NAMESPACE } from "@/lib/pinecone";
import { top_k } from "@/lib/config";

export const runtime = "nodejs";

const BodySchema = z.object({
  question: z.string().min(3),
});

const FALLBACK = "I don't know based on the provided TED data.";

function buildSystemPrompt() {
  return (
    "You are a TED Talk assistant that answers questions strictly and only based on the TED dataset context provided to you (metadata and transcript passages). " +
    "You must not use any external knowledge, the open internet, or information that is not explicitly contained in the retrieved context. " +
    `If the answer cannot be determined from the provided context, respond EXACTLY with this sentence and nothing else: ${FALLBACK} ` +
    "Always explain your answer using the given context, quoting or paraphrasing the relevant transcript or metadata when helpful."
  );
}

/* ---------- Mission 4 helpers ---------- */

function extractRequestedCount(q: string): number | null {
  const m = q.match(/\b(exactly\s*)?(\d+)\b/i);
  if (!m) return null;
  return Number(m[2]);
}

function isListRequest(q: string): boolean {
  return /\b(list|titles?|recommend|top)\b/i.test(q);
}

/* -------------------------------------- */

export async function POST(req: Request) {
  try {
    const json = await req.json();
    const { question } = BodySchema.parse(json);

    // 1) Embed query
    const [{ embedding }] = await embedTexts([question]);

    // 2) Query Pinecone
    const index = getPineconeIndex();
    const res = await index.namespace(DEFAULT_NAMESPACE).query({
      vector: embedding,
      topK: Math.min(top_k, 30),
      includeMetadata: true,
    });

    const matches = res.matches ?? [];

    /* ---------- Mission 4 dedup logic ---------- */

    const requestedN = extractRequestedCount(question);
    const needsDedup = isListRequest(question) && requestedN !== null;

    let filtered = matches;

    if (needsDedup) {
      const seen = new Set<string>();
      filtered = [];
      for (const m of matches) {
        const md = (m.metadata ?? {}) as any;
        const tid = String(md.talk_id ?? "");
        if (!tid || seen.has(tid)) continue;
        seen.add(tid);
        filtered.push(m);
        if (filtered.length >= requestedN) break;
      }
    }

    // Build context array in EXACT required shape
    const context = filtered.map((m) => {
      const md = (m.metadata ?? {}) as any;
      return {
        talk_id: String(md.talk_id ?? ""),
        title: String(md.title ?? ""),
        chunk: String(md.text ?? ""),
        score: Number(m.score ?? 0),
      };
    });

    /* ------------------------------------------ */

    const System = buildSystemPrompt();

    const contextBlock =
      context.length === 0
        ? "NO CONTEXT RETRIEVED."
        : context
            .map(
              (c, i) =>
                `[${i + 1}] ${c.talk_id} | ${c.title} | score=${c.score}\n${c.chunk}`
            )
            .join("\n\n");

    const User = `QUESTION:\n${question}\n\nCONTEXT:\n${contextBlock}`;

    // If no context → strict fallback
    if (context.length === 0) {
      return NextResponse.json({
        response: FALLBACK,
        context: [],
        Augmented_prompt: { System, User },
      });
    }

    // 3) Ask chat model
    const env = getEnv();
    const { default: OpenAI } = await import("openai");

    const client = new OpenAI({
      apiKey: env.OPENAI_API_KEY,
      baseURL: env.OPENAI_BASE_URL,
    });

    const completion = await client.chat.completions.create({
      model: env.CHAT_MODEL,
      messages: [
        { role: "system", content: System },
        { role: "user", content: User },
      ],
      temperature: 1,
    });

    let response =
      completion.choices?.[0]?.message?.content?.trim() ?? "";

    // ---------- Mission 3 fallback enforcement ----------

    if (!response) response = FALLBACK;

    const lower = response.toLowerCase();
    const looksLikeIDK =
      lower.includes("i don't know") ||
      lower.includes("i do not know") ||
      lower.includes("cannot determine") ||
      lower.includes("not enough information") ||
      lower.includes("insufficient context");

    if (looksLikeIDK) response = FALLBACK;

    // ---------------------------------------------------

    return NextResponse.json({
      response,
      context,
      Augmented_prompt: { System, User },
    });
  } catch (err: any) {
    console.error("❌ /api/prompt error:", err);
    return NextResponse.json(
      { error: String(err?.message ?? err) },
      { status: 500 }
    );
  }
}
