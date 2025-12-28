import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { getEnv } from "@/lib/env";
import { getPineconeIndex } from "@/lib/pinecone";



function fileExists(relPath: string): boolean {
  return fs.existsSync(path.join(process.cwd(), relPath));
}

function main() {
  console.log("✅ Running local validation...");

  // Env (no keys required yet)
  const env = getEnv();
  console.log("✅ Env schema OK");
  console.log(`   EMBEDDING_MODEL=${env.EMBEDDING_MODEL}`);
  console.log(`   CHAT_MODEL=${env.CHAT_MODEL}`);

  // Pinecone connectivity check
  const index = getPineconeIndex();
  index.describeIndexStats().then((stats) => {
    console.log("🧠 Pinecone index stats:", stats);
  });

  // Project structure sanity
  const required = [
    "src/app/api/stats/route.ts",
    "src/app/api/prompt/route.ts",
    "src/lib/config.ts",
    "src/lib/env.ts",
    "scripts/ingest.ts",
    "scripts/validate.ts",
    ".env.example",
  ];

  const missing = required.filter((p) => !fileExists(p));
  if (missing.length > 0) {
    console.error("❌ Missing required files:");
    for (const m of missing) console.error(`   - ${m}`);
    process.exit(1);
  }

  console.log("✅ Required files present");
  console.log("✅ Validation complete");
}

main();




