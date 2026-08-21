import { Box, CircularProgress, Typography } from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router';
import { fetchPublicRoot } from '../api/public.api';
import { PublicShell } from '../layouts/PublicShell';
import { PublicItemList } from '../features/browser/PublicItemList';
import { usePaginatedItems } from '../hooks/usePaginatedItems';

export function PublicRootPage() {
  const { token } = useParams<{ token: string }>();
  const query = useQuery({
    queryKey: ['public-root', token],
    queryFn: () => fetchPublicRoot(token!),
    enabled: !!token,
    retry: false,
  });

  const pagination = usePaginatedItems(
    query.data?.items,
    query.data?.nextCursor,
    token ?? '',
    (cursor) => fetchPublicRoot(token!, cursor),
  );

  if (query.isError) {
    return (
      <PublicShell>
        <Box sx={{ px: 3, py: 8, textAlign: 'center' }}>
          <Typography variant="body1">This link is invalid or no longer available.</Typography>
        </Box>
      </PublicShell>
    );
  }

  if (query.isLoading || !query.data) {
    return (
      <PublicShell>
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
          <CircularProgress />
        </Box>
      </PublicShell>
    );
  }

  return (
    <PublicShell>
      <Typography variant="h5" sx={{ px: 3, pt: 2, fontWeight: 700 }}>
        {query.data.dataRoomName}
      </Typography>
      <PublicItemList
        token={token!}
        items={pagination.items}
        isLoading={false}
        hasMore={pagination.hasMore}
        onLoadMore={pagination.loadMore}
      />
    </PublicShell>
  );
}
