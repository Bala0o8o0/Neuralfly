const STOP_WORDS = new Set([
  "the", "a", "an", "and", "or", "of", "to", "in", "on", "for", "with", "about",
  "what", "when", "where", "which", "this", "that", "is", "are", "was", "were",
  "how", "why", "can", "should", "from", "into", "than", "then", "will", "would",
  "please", "tell", "give", "make", "help", "need", "want", "know", "like",
]);

/** Normalised key used to spot duplicate memories regardless of case/punctuation. */
export function normalizeMemoryKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Remove exact/near duplicates, keeping the first (newest-first lists keep the newest copy). */
export function dedupeMemories(memories: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of memories) {
    const text = raw.trim();
    if (!text) continue;
    const key = normalizeMemoryKey(text);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(text);
  }
  return out;
}

function queryTerms(query: string): string[] {
  return Array.from(
    new Set(
      query
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length > 2 && !STOP_WORDS.has(w))
    )
  );
}

/**
 * Pick the memories actually relevant to this chat instead of dumping all of them.
 * Keeps the most relevant matches plus the newest few facts (likely core profile facts).
 */
export function selectRelevantMemories(
  memories: string[],
  query: string,
  options?: { max?: number; alwaysRecent?: number; maxChars?: number }
): string[] {
  const max = options?.max ?? 12;
  const alwaysRecent = options?.alwaysRecent ?? 3;
  const maxChars = options?.maxChars ?? 2200;
  const clean = dedupeMemories(memories);
  if (clean.length === 0) return [];

  const terms = queryTerms(query);
  const scored = clean
    .map((text, index) => {
      const lower = text.toLowerCase();
      const score = terms.reduce(
        (sum, term) => sum + (lower.includes(term) ? 1 : 0),
        0
      );
      return { text, index, score };
    })
    .sort((a, b) => b.score - a.score || a.index - b.index);

  const picked: string[] = [];
  const used = new Set<string>();
  const push = (text: string) => {
    if (picked.length < max && !used.has(text)) {
      used.add(text);
      picked.push(text);
    }
  };

  for (const item of scored.filter((s) => s.score > 0)) push(item.text);
  for (const text of clean.slice(0, alwaysRecent)) push(text);

  const out: string[] = [];
  let chars = 0;
  for (const text of picked) {
    if (chars + text.length > maxChars && out.length > 0) break;
    out.push(text);
    chars += text.length;
  }
  return out;
}
