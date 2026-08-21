export const MAX_FILE_SIZE_BYTES = 26_214_400; // 25 MiB
export const MAX_UPLOAD_BATCH = 10;
export const MAX_CONCURRENT_UPLOADS = 3;
export const ALLOWED_MEDIA_TYPE = 'application/pdf';
export const SEARCH_DEBOUNCE_MS = 2000;
export const SEARCH_MIN_CHARS = 2;
export const SEARCH_RESULT_CAP = 50;
export const DEFAULT_PAGE_SIZE = 50;

export function formatBytes(bytes: number | string): string {
  const value = typeof bytes === 'string' ? Number(bytes) : bytes;
  if (!Number.isFinite(value) || value <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const exponent = Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1);
  const size = value / 1024 ** exponent;
  return `${size.toFixed(exponent === 0 ? 0 : 1)} ${units[exponent]}`;
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
