import { Box, CircularProgress, Typography } from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { Navigate, useParams } from 'react-router';
import { resolvePublicToken } from '../api/public.api';
import { PublicShell } from '../layouts/PublicShell';

export function PublicResolvePage() {
  const { token } = useParams<{ token: string }>();
  const query = useQuery({
    queryKey: ['public-resolve', token],
    queryFn: () => resolvePublicToken(token!),
    enabled: !!token,
    retry: false,
  });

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

  const { kind, nodeId } = query.data;
  if (kind === 'DATA_ROOM') return <Navigate to={`/public/${token}/root`} replace />;
  if (kind === 'FOLDER') return <Navigate to={`/public/${token}/folders/${nodeId}`} replace />;
  return <Navigate to={`/public/${token}/files/${nodeId}`} replace />;
}
