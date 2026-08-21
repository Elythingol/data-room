import { Box, CircularProgress, Typography } from '@mui/material';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router';
import { fetchFolderChildren, fetchFolderDetail } from '../api/folders.api';
import { AppShell } from '../layouts/AppShell';
import { AppBreadcrumbs } from '../components/AppBreadcrumbs';
import { ItemBrowser } from '../features/browser/ItemBrowser';
import { UploadPanel } from '../features/upload/UploadPanel';
import { useUploadQueue } from '../features/upload/useUploadQueue';
import { usePaginatedItems } from '../hooks/usePaginatedItems';

export function FolderPage() {
  const { dataRoomId, folderId } = useParams<{ dataRoomId: string; folderId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const listQueryKey = ['folder-detail', folderId] as const;
  const detailQuery = useQuery({
    queryKey: listQueryKey,
    queryFn: () => fetchFolderDetail(folderId!),
    enabled: !!folderId,
    retry: false,
  });

  const pagination = usePaginatedItems(
    detailQuery.data?.page.items,
    detailQuery.data?.page.nextCursor,
    folderId ?? '',
    (cursor) => fetchFolderChildren(folderId!, cursor),
  );

  const uploadQueue = useUploadQueue({
    dataRoomId: detailQuery.data?.dataRoomId ?? dataRoomId ?? '',
    parentNodeId: folderId,
    onUploaded: () => queryClient.invalidateQueries({ queryKey: listQueryKey }),
  });

  if (detailQuery.isError) {
    return (
      <AppShell>
        <Box sx={{ px: 3, py: 6, textAlign: 'center' }}>
          <Typography variant="body1" sx={{ mb: 2 }}>
            This folder is no longer available.
          </Typography>
          <Typography
            component="button"
            variant="body2"
            color="primary"
            sx={{ background: 'none', border: 'none', cursor: 'pointer' }}
            onClick={() => navigate(dataRoomId ? `/data-rooms/${dataRoomId}` : '/data-rooms')}
          >
            Return to Data Room
          </Typography>
        </Box>
      </AppShell>
    );
  }

  if (detailQuery.isLoading || !detailQuery.data) {
    return (
      <AppShell>
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
          <CircularProgress />
        </Box>
      </AppShell>
    );
  }

  const detail = detailQuery.data;

  return (
    <AppShell>
      <AppBreadcrumbs
        dataRoomId={detail.dataRoomId}
        dataRoomName={detail.dataRoomName}
        ancestors={detail.breadcrumb}
        currentName={detail.name}
      />
      <Typography variant="h5" sx={{ px: 3, fontWeight: 700 }}>
        {detail.name}
      </Typography>
      <ItemBrowser
        dataRoomId={detail.dataRoomId}
        parentNodeId={folderId}
        items={pagination.items}
        isOwner={detail.isOwner}
        isLoading={false}
        hasMore={pagination.hasMore}
        onLoadMore={pagination.loadMore}
        listQueryKey={listQueryKey}
        onUploadFiles={(files) => uploadQueue.addFiles(files)}
      />
      <UploadPanel
        items={uploadQueue.items}
        open={uploadQueue.panelOpen}
        onClose={() => uploadQueue.setPanelOpen(false)}
        onRetry={uploadQueue.retry}
        onCancel={uploadQueue.cancel}
      />
    </AppShell>
  );
}
