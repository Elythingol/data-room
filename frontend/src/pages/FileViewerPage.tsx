import { Box, Button, CircularProgress, Typography } from '@mui/material';
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router';
import { fetchFileView } from '../api/files.api';
import { AppShell } from '../layouts/AppShell';
import { AppBreadcrumbs } from '../components/AppBreadcrumbs';

export function FileViewerPage() {
  const { fileId } = useParams<{ fileId: string }>();

  const query = useQuery({
    queryKey: ['file-view', fileId],
    queryFn: () => fetchFileView(fileId!),
    enabled: !!fileId,
    retry: false,
    staleTime: 0, // signed URLs are short-lived; always re-check on navigation
  });

  if (query.isError) {
    return (
      <AppShell>
        <Box sx={{ px: 3, py: 6, textAlign: 'center' }}>
          <Typography variant="body1">This file is no longer available.</Typography>
        </Box>
      </AppShell>
    );
  }

  if (query.isLoading || !query.data) {
    return (
      <AppShell>
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
          <CircularProgress aria-label="Loading document" />
        </Box>
      </AppShell>
    );
  }

  const detail = query.data;

  return (
    <AppShell>
      <AppBreadcrumbs
        dataRoomId={detail.dataRoomId}
        dataRoomName={detail.dataRoomName}
        ancestors={detail.breadcrumb}
        currentName={detail.name}
      />
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 3, pb: 1 }}>
        <PictureAsPdfIcon color="error" />
        <Typography variant="h6" sx={{ flexGrow: 1 }} noWrap>
          {detail.name}
        </Typography>
        <Button
          startIcon={<OpenInNewIcon />}
          onClick={() => window.open(detail.viewUrl, '_blank', 'noopener,noreferrer')}
        >
          Open in new tab
        </Button>
      </Box>
      <Box sx={{ px: 3, pb: 3 }}>
        <Box
          component="iframe"
          key={detail.viewUrl}
          src={detail.viewUrl}
          title={`PDF preview: ${detail.name}`}
          referrerPolicy="no-referrer"
          onError={() => query.refetch()}
          sx={{
            width: '100%',
            height: 'calc(100vh - 220px)',
            minHeight: 400,
            border: '1px solid',
            borderColor: 'divider',
            borderRadius: 1,
          }}
        />
      </Box>
    </AppShell>
  );
}
