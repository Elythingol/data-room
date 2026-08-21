import { Box, Button, CircularProgress, Typography } from '@mui/material';
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router';
import { fetchPublicFile } from '../api/public.api';
import { PublicShell } from '../layouts/PublicShell';
import { AppBreadcrumbs } from '../components/AppBreadcrumbs';

export function PublicFileViewerPage() {
  const { token, nodeId } = useParams<{ token: string; nodeId: string }>();
  const query = useQuery({
    queryKey: ['public-file', token, nodeId],
    queryFn: () => fetchPublicFile(token!, nodeId!),
    enabled: !!token && !!nodeId,
    retry: false,
    staleTime: 0,
  });

  if (query.isError) {
    return (
      <PublicShell>
        <Box sx={{ px: 3, py: 8, textAlign: 'center' }}>
          <Typography variant="body1">This file is no longer available.</Typography>
        </Box>
      </PublicShell>
    );
  }

  if (query.isLoading || !query.data) {
    return (
      <PublicShell>
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
          <CircularProgress aria-label="Loading document" />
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
    </PublicShell>
  );
}
