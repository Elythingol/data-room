export interface PaginatedResult<T> {
  items: T[];
  nextCursor: string | null;
}

export interface CappedResult<T> {
  items: T[];
  truncated: boolean;
}
