import type { NoteSummary } from "./types";

const SHORT_CODE_LENGTH = 6;
const BASE36_SPACE = 36 ** SHORT_CODE_LENGTH; // 2,176,782,336

export function getNoteSeedKey(
  note: Pick<NoteSummary, "notionPageId" | "slug">,
): string {
  if (note.notionPageId && note.notionPageId.trim().length > 0) {
    return note.notionPageId.replace(/-/g, "").trim().toLowerCase();
  }
  return note.slug.trim().toLowerCase();
}

export function generateShortCode(seed: string): string {
  const bytes = new TextEncoder().encode(seed);
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;

  for (const byte of bytes) {
    h1 ^= byte;
    h1 = Math.imul(h1, 0x01000193);

    h2 ^= byte;
    h2 = Math.imul(h2, 0x85ebca6b);
  }

  // Finalize avalanche mixing
  h1 ^= h1 >>> 16;
  h1 = Math.imul(h1, 0x85ebca6b);
  h1 ^= h1 >>> 13;

  h2 ^= h2 >>> 15;
  h2 = Math.imul(h2, 0xc2b2ae35);
  h2 ^= h2 >>> 16;

  // Combine into an exact 48-bit safe integer (< 2^53)
  const combined = ((h1 >>> 0) * 65536 + ((h2 >>> 0) & 0xffff)) % BASE36_SPACE;
  return combined.toString(36).padStart(SHORT_CODE_LENGTH, "0");
}

export function assignShortCodes<T extends Pick<NoteSummary, "shortCode" | "notionPageId" | "slug">>(
  notes: T[],
): T[] {
  const used = new Set<string>();

  return notes.map((note) => {
    const existing = note.shortCode?.trim().toLowerCase();
    if (existing && !used.has(existing)) {
      used.add(existing);
      return existing === note.shortCode ? note : { ...note, shortCode: existing };
    }

    const seed = getNoteSeedKey(note);
    let candidate = generateShortCode(seed);
    let attempt = 1;
    while (used.has(candidate)) {
      candidate = generateShortCode(`${seed}#${attempt}`);
      attempt += 1;
    }

    used.add(candidate);
    return { ...note, shortCode: candidate };
  });
}

export function getNoteShortCode(
  note: Pick<NoteSummary, "shortCode" | "notionPageId" | "slug">,
): string {
  if (note.shortCode && note.shortCode.trim().length > 0) {
    return note.shortCode.trim().toLowerCase();
  }
  return generateShortCode(getNoteSeedKey(note));
}

export function getNoteShortPath(
  note: Pick<NoteSummary, "shortCode" | "notionPageId" | "slug">,
  wikiPageSlug?: string | null,
): string {
  const code = getNoteShortCode(note);
  if (wikiPageSlug && wikiPageSlug.trim().length > 0) {
    return `/p/${encodeURIComponent(code)}?page=${encodeURIComponent(wikiPageSlug)}`;
  }
  return `/p/${encodeURIComponent(code)}`;
}
