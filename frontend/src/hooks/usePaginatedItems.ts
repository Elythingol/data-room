import { useEffect, useState } from 'react';
import type { NodeSummary, PaginatedResult } from '../types/api';

/**
 * Accumulates keyset-paginated "Load more" pages on top of an initial page.
 * `resetKey` should change whenever the underlying collection changes (e.g. a
 * different folder id) so the accumulated extra pages are cleared.
 */
export function usePaginatedItems(
  initialItems: NodeSummary[] | undefined,
  initialCursor: string | null | undefined,
  resetKey: string,
  fetchNext: (cursor: string) => Promise<PaginatedResult<NodeSummary>>,
) {
  const [extraItems, setExtraItems] = useState<NodeSummary[]>([]);
  const [cursor, setCursor] = useState<string | null>(initialCursor ?? null);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    setExtraItems([]);
    setCursor(initialCursor ?? null);
  }, [resetKey, initialCursor]);

  const loadMore = async () => {
    if (!cursor) return;
    setLoadingMore(true);
    try {
      const page = await fetchNext(cursor);
      setExtraItems((prev) => [...prev, ...page.items]);
      setCursor(page.nextCursor);
    } finally {
      setLoadingMore(false);
    }
  };

  return {
    items: [...(initialItems ?? []), ...extraItems],
    hasMore: !!cursor,
    loadMore,
    loadingMore,
  };
}
