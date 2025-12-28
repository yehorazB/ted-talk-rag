import { z } from "zod";

const EnvSchema = z.object({
  PINECONE_API_KEY: z.string().optional(),
  PINECONE_INDEX: z.string().optional(),
  PINECONE_ENVIRONMENT: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),

  EMBEDDING_MODEL: z.string().default("RPRTHPB-text-embedding-3-small"),
  CHAT_MODEL: z.string().default("RPRTHPB-gpt-5-mini"),
  PINECONE_HOST: z.string().default(""),
  OPENAI_BASE_URL: z.string().optional(),

});

export type Env = z.infer<typeof EnvSchema>;

export function getEnv(): Env {
  const parsed = EnvSchema.safeParse({
    PINECONE_API_KEY: process.env.PINECONE_API_KEY,
    PINECONE_INDEX: process.env.PINECONE_INDEX,
    PINECONE_ENVIRONMENT: process.env.PINECONE_ENVIRONMENT,
    EMBEDDING_MODEL: process.env.EMBEDDING_MODEL,
    CHAT_MODEL: process.env.CHAT_MODEL,
    OPENAI_API_KEY: process.env.OPENAI_API_KEY,
    PINECONE_HOST: process.env.PINECONE_HOST,
    OPENAI_BASE_URL: process.env.OPENAI_BASE_URL,



  });

  if (!parsed.success) {
    // Keep it super readable for beginners
    const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
    throw new Error(`Invalid environment variables:\n- ${issues.join("\n- ")}`);
  }

  return parsed.data;
}

export function requirePineconeEnv(): Required<Pick<Env, "PINECONE_API_KEY" | "PINECONE_INDEX" | "PINECONE_ENVIRONMENT" | "PINECONE_HOST">> {
  const env = getEnv();

  const missing = ["PINECONE_API_KEY", "PINECONE_INDEX", "PINECONE_ENVIRONMENT", "PINECONE_HOST"].filter((k) => {
    const v = (env as any)[k];
    return !v || String(v).trim().length === 0;
  });

  if (missing.length > 0) {
    throw new Error(
      `Missing Pinecone env vars: ${missing.join(", ")}\n` +
        `Create a .env file in the project root (ted-talk-rag/.env) or set them in your shell.`
    );
  }

  return {
    PINECONE_API_KEY: env.PINECONE_API_KEY!,
    PINECONE_INDEX: env.PINECONE_INDEX!,
    PINECONE_ENVIRONMENT: env.PINECONE_ENVIRONMENT!,
    PINECONE_HOST: env.PINECONE_HOST,
  };
}
