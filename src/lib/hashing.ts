import crypto from "node:crypto";

export function normalizeText(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

export function hashText8(text: string): string {
  const normalized = normalizeText(text);
  return crypto.createHash("sha256").update(normalized).digest("hex").slice(0, 8);
}
