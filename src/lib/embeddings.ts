import "dotenv/config";

import { getEnv } from "@/lib/env";

/**
 * NOTE:
 * This function is intentionally thin.
 * It will be used by ingestion and RAG later.
 * Do NOT call it casually (budget-sensitive).
 */

export type EmbeddingResult = {
  embedding: number[];
};

export async function embedTexts(texts: string[]): Promise<EmbeddingResult[]> {
  const env = getEnv();

  // Lazy import to keep serverless bundle smaller
  const { default: OpenAI } = await import("openai");

  const client = new OpenAI({
  apiKey: env.OPENAI_API_KEY,
  baseURL: env.OPENAI_BASE_URL,
});


  const response = await client.embeddings.create({
    model: env.EMBEDDING_MODEL,
    input: texts,
  });

  return response.data.map((d) => ({
    embedding: d.embedding,
  }));
}
