/**
 * Names written as #tag in a note or task. A leading space, line start or
 * bracket counts as a boundary, so «C#» and mid-word hashes stay plain text.
 */
export function extractHashtags(text: string): string[] {
  if (!text) return [];
  const found = new Set<string>();
  const pattern = /(?:^|[\s([{،؛:>])#([\p{L}\p{N}_-]{1,40})/gu;
  for (const match of text.matchAll(pattern)) {
    const name = match[1]?.trim();
    if (name) found.add(name);
  }
  return [...found];
}

/**
 * The hashtag under a caret, used to make a typed #tag clickable.
 * `offset` is the caret position inside its text node.
 */
export function hashtagAtPosition(text: string, offset: number): string | null {
  if (!text) return null;
  const caret = Math.max(0, Math.min(offset, text.length));
  const start = text.lastIndexOf('#', Math.max(0, caret - 1));
  if (start < 0) return null;
  if (start > 0 && !/[\s([{،؛:>]/.test(text[start - 1])) return null;

  const after = text.slice(start + 1, caret + 40);
  const match = /^[\p{L}\p{N}_-]+/u.exec(after);
  return match?.[0] ?? null;
}
