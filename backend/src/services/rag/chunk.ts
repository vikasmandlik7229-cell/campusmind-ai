/**
 * Splits text into overlapping word-based chunks suitable for embedding.
 *
 * Defaults target ~500 tokens per chunk with ~18% overlap. There's no cheap way to count tokens
 * the way Voyage's tokenizer does, so this approximates using ~1.3 tokens per English word
 * (500 tokens ≈ 380 words), which is close enough for chunk sizing at prototype scale.
 */
export function chunkText(text: string, chunkSize = 380, overlap = 70): string[] {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length === 0) return [];

  const words = normalized.split(" ");
  const chunks: string[] = [];
  let start = 0;
  while (start < words.length) {
    const end = Math.min(start + chunkSize, words.length);
    chunks.push(words.slice(start, end).join(" "));
    if (end === words.length) break;
    start = end - overlap;
  }
  return chunks;
}
