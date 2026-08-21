/**
 * Canonical collision key for a display name. Used for sibling-name conflict
 * checks and search matching. Unicode-normalized, trimmed, whitespace-collapsed,
 * and lower-cased so visually equivalent names collide as expected.
 */
export function toNameKey(name: string): string {
  return name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
}

export function isValidPdfFileName(name: string): boolean {
  return /\.pdf$/i.test(name.trim());
}

const LIKE_ESCAPE_CHAR = '\\';

/** Escapes % _ and the escape character itself for a safe ILIKE contains pattern. */
export function escapeLikePattern(fragment: string): string {
  return fragment
    .replace(/\\/g, `${LIKE_ESCAPE_CHAR}${LIKE_ESCAPE_CHAR}`)
    .replace(/%/g, `${LIKE_ESCAPE_CHAR}%`)
    .replace(/_/g, `${LIKE_ESCAPE_CHAR}_`);
}
