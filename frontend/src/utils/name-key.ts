/** Mirrors the backend's canonical name-key helper for early client-side duplicate detection. */
export function toNameKey(name: string): string {
  return name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
}

export function isValidPdfFileName(name: string): boolean {
  return /\.pdf$/i.test(name.trim());
}
