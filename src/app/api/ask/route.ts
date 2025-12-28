import { NextResponse } from "next/server";

import { embedTexts } from "@/lib/embeddings";
import { getPineconeIndex, DEFAULT_NAMESPACE } from "@/lib/pinecone";
import { getEnv } from "@/lib/env";

export const runtime = "nodejs"; // important: Pinecone + Node SDKs

type AskBody = {
  question?: string;
  topK?: number;
};

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as AskBody;
    const question = (body.question ?? "").trim();
    const topK = Number.isFinite(body.topK) ? Number(body.topK) : 8;

    if (!question) {
      return NextResponse.json({ error: "Missing question" }, { status: 400 });
    }

    // 1) Embed the question
    const [{ embedding }] = await embedTexts([question]);

    // 2) Query Pinecone
    const index = getPineconeIndex();
    const queryRes = await index.namespace(DEFAULT_NAMESPACE).query({
      vector: embedding,
      topK,
      includeMetadata: true,
    });

    const contexts = (queryRes.matches ?? [])
      .map((m) => (m.metadata as any)?.text as string | undefined)
      .filter(Boolean);

    // 3) Ask the chat model using retrieved contexts
    const env = getEnv();

    const { default: OpenAI } = await import("openai");
    const client = new OpenAI({
      apiKey: env.OPENAI_API_KEY,
      baseURL: process.env.OPENAI_BASE_URL, // you set this to https://api.llmod.ai/v1
    });

    const contextBlock =
      contexts.length > 0
        ? contexts.map((t, i) => `--- CHUNK ${i + 1} ---\n${t}`).join("\n\n")
        : "NO CONTEXT FOUND";

    const completion = await client.chat.completions.create({
      model: env.CHAT_MODEL,
      messages: [
        {
          role: "system",
          content:
            "You are a helpful assistant. Answer ONLY using the provided context. If the context is insufficient, say you don't know.",
        },
        {
          role: "user",
          content: `CONTEXT:\n${contextBlock}\n\nQUESTION:\n${question}`,
        },
      ],
      temperature: 1,
    });

    const answer = completion.choices?.[0]?.message?.content ?? "";

    return NextResponse.json({
      question,
      topK,
      retrieved: contexts.length,
      answer,
      // optional debugging: show IDs + scores
      matches: (queryRes.matches ?? []).map((m) => ({
        id: m.id,
        score: m.score,
      })),
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message ?? "Unknown error" },
      { status: 500 }
    );
  }
}
