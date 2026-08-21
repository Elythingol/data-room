import { Box, Button, CircularProgress, Typography } from '@mui/material';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import ShareIcon from '@mui/icons-material/Share';
import { fetchDataRoomRoot, fetchDataRoomRootChildren } from '../../api/data-rooms.api';
import { ItemBrowser } from './ItemBrowser';
import { SharedWithMeSection } from './SharedWithMeSection';
import { UploadPanel } from '../upload/UploadPanel';
import { useUploadQueue } from '../upload/useUploadQueue';
import { usePaginatedItems } from '../../hooks/usePaginatedItems';
import { useUiStore } from '../../stores/ui.store';

/** Shared root-browsing view for both the caller's own default room and a shared room reached via a grant. */
export function DataRoomRootView({
  dataRoomId,
  showSharedWithMe,
}: {
  dataRoomId: string;
  showSharedWithMe: boolean;
}) {
  const queryClient = useQueryClient();
  const openShareDialog = useUiStore((s) => s.openShareDialog);

  const listQueryKey = ['data-room-root', dataRoomId] as const;
  const rootQuery = useQuery({
    queryKey: listQueryKey,
    queryFn: () => fetchDataRoomRoot(dataRoomId),
    retry: false,
  });

  const pagination = usePaginatedItems(
    rootQuery.data?.page.items,
    rootQuery.data?.page.nextCursor,
    dataRoomId,
    (cursor) => fetchDataRoomRootChildren(dataRoomId, cursor),
  );

  const uploadQueue = useUploadQueue({
    dataRoomId,
    onUploaded: () => queryClient.invalidateQueries({ queryKey: listQueryKey }),
  });

  if (rootQuery.isError) {
    return (
      <Box sx={{ px: 3, py: 6, textAlign: 'center' }}>
        <Typography variant="body1">This Data Room is no longer available.</Typography>
      </Box>
    );
  }

  if (rootQuery.isLoading || !rootQuery.data) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <>
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          px: 3,
          pt: 2,
        }}
      >
        <Typography variant="h5" sx={{ fontWeight: 700 }}>
          {rootQuery.data.name}
        </Typography>
        {rootQuery.data.isOwner && (
          <Button startIcon={<ShareIcon />} onClick={() => openShareDialog({ kind: 'DATA_ROOM' })}>
            Share Data Room
          </Button>
        )}
      </Box>
      <Typography variant="subtitle1" sx={{ px: 3, mt: 2, fontWeight: 600 }}>
        My Files
      </Typography>
      <ItemBrowser
        dataRoomId={dataRoomId}
        items={pagination.items}
        isOwner={rootQuery.data.isOwner}
        isLoading={false}
        hasMore={pagination.hasMore}
        onLoadMore={pagination.loadMore}
        listQueryKey={listQueryKey}
        onUploadFiles={(files) => uploadQueue.addFiles(files)}
        emptyMessage="This is the Data Room root. Use New folder or Upload to get started."
      />
      {showSharedWithMe && <SharedWithMeSection />}
      <UploadPanel
        items={uploadQueue.items}
        open={uploadQueue.panelOpen}
        onClose={() => uploadQueue.setPanelOpen(false)}
        onRetry={uploadQueue.retry}
        onCancel={uploadQueue.cancel}
      />
    </>
  );
}
