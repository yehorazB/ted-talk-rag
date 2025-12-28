import { Pinecone } from "@pinecone-database/pinecone";
import { requirePineconeEnv } from "@/lib/env";

export const DEFAULT_NAMESPACE = "ted-talks-en";

export function getPineconeClient(): Pinecone {
  const { PINECONE_API_KEY } = requirePineconeEnv();
  return new Pinecone({ apiKey: PINECONE_API_KEY });
}

export function getPineconeIndex() {
  const { PINECONE_INDEX, PINECONE_HOST } = requirePineconeEnv();
  const pc = getPineconeClient();
  return pc.index(PINECONE_INDEX, PINECONE_HOST);
}

