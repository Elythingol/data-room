import type { ReactElement } from 'react';
import { Navigate } from 'react-router';
import { Box, CircularProgress } from '@mui/material';
import { useSession } from '../hooks/useSession';

export function PublicOnlyRoute({ children }: { children: ReactElement }): ReactElement {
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

  if (session) {
    return <Navigate to="/data-rooms" replace />;
  }

  return children;
}
