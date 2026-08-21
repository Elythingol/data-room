import { Box, CircularProgress } from '@mui/material';
import { Navigate } from 'react-router';
import { useSession } from '../hooks/useSession';

export function RootRedirectPage() {
  const { session, isLoading } = useSession();

  if (isLoading) {
    return (
      <Box
        sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh' }}
      >
        <CircularProgress aria-label="Loading" />
      </Box>
    );
  }

  return <Navigate to={session ? '/data-rooms' : '/login'} replace />;
}
