import { chunk_size, overlap_ratio } from "@/lib/config";

/**
 * Pragmatic token estimation:
 * ~4 chars per token (English text).
 */
function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

export type Chunk = {
  index: number;
  text: string;
};

export function chunkText(input: string): Chunk[] {
  const text = input.replace(/\r\n/g, "\n");
  const maxTokens = chunk_size;
  const overlapTokens = Math.floor(maxTokens * overlap_ratio);

  if (maxTokens <= 0) return [];

  const approxCharsPerToken = 4;
  const maxChars = maxTokens * approxCharsPerToken;
  const overlapChars = overlapTokens * approxCharsPerToken;

  const chunks: Chunk[] = [];
  let start = 0;
  let index = 0;

  while (start < text.length) {
    const end = Math.min(start + maxChars, text.length);
    const slice = text.slice(start, end).trim();

    if (slice.length > 0) {
      chunks.push({ index, text: slice });
      index += 1;
    }

    if (end === text.length) break;
    start = Math.max(0, end - overlapChars);
  }

  return chunks;
}
