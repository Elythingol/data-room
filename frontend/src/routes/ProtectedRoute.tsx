import type { ReactElement } from 'react';
import { Navigate, useLocation } from 'react-router';
import { Box, CircularProgress } from '@mui/material';
import { useSession } from '../hooks/useSession';

export function ProtectedRoute({ children }: { children: ReactElement }): ReactElement {
  const { session, isLoading } = useSession();
  const location = useLocation();

  if (isLoading) {
    return (
      <Box
        sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh' }}
      >
        <CircularProgress aria-label="Loading" />
      </Box>
    );
  }

  if (!session) {
    const next = location.pathname + location.search;
    const safeNext = next.startsWith('/') && !next.startsWith('//') ? next : undefined;
    return <Navigate to="/login" state={{ next: safeNext }} replace />;
  }

  return children;
}
