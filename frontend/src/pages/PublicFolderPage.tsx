import { Box, CircularProgress, Typography } from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router';
import { fetchPublicFolder, fetchPublicFolderChildren } from '../api/public.api';
import { PublicShell } from '../layouts/PublicShell';
import { PublicItemList } from '../features/browser/PublicItemList';
import { AppBreadcrumbs } from '../components/AppBreadcrumbs';
import { usePaginatedItems } from '../hooks/usePaginatedItems';

export function PublicFolderPage() {
  const { token, nodeId } = useParams<{ token: string; nodeId: string }>();
  const query = useQuery({
    queryKey: ['public-folder', token, nodeId],
    queryFn: () => fetchPublicFolder(token!, nodeId!),
    enabled: !!token && !!nodeId,
    retry: false,
  });

  const pagination = usePaginatedItems(
    query.data?.page.items,
    query.data?.page.nextCursor,
    nodeId ?? '',
    (cursor) => fetchPublicFolderChildren(token!, nodeId!, cursor),
  );

  if (query.isError) {
    return (
      <PublicShell>
        <Box sx={{ px: 3, py: 8, textAlign: 'center' }}>
          <Typography variant="body1">This folder is no longer available.</Typography>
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

  const detail = query.data;

  return (
    <PublicShell>
      <AppBreadcrumbs
        dataRoomId={detail.dataRoomId}
        dataRoomName={detail.dataRoomName}
        ancestors={detail.breadcrumb}
        currentName={detail.name}
        linkPrefix={`/public/${token}`}
      />
      <Typography variant="h5" sx={{ px: 3, fontWeight: 700 }}>
        {detail.name}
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
