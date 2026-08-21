import { useEffect, useState } from 'react';
import { Alert, Box, Button, CircularProgress, Typography } from '@mui/material';
import { useNavigate } from 'react-router';
import { AuthLayout } from '../layouts/AuthLayout';
import { supabase } from '../api/supabase-client';

export function AuthConfirmPage() {
  const [status, setStatus] = useState<'pending' | 'failed'>('pending');
  const navigate = useNavigate();

  useEffect(() => {
    let cancelled = false;

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session && !cancelled) navigate('/data-rooms', { replace: true });
    });

    supabase.auth.getSession().then(({ data }) => {
      if (data.session && !cancelled) navigate('/data-rooms', { replace: true });
    });

    const timeout = setTimeout(() => {
      if (!cancelled) setStatus('failed');
    }, 8000);

    return () => {
      cancelled = true;
      subscription.subscription.unsubscribe();
      clearTimeout(timeout);
    };
  }, [navigate]);

  if (status === 'failed') {
    return (
      <AuthLayout>
        <Alert severity="error" sx={{ mb: 2 }}>
          This confirmation link is invalid or has expired.
        </Alert>
        <Button fullWidth variant="contained" onClick={() => navigate('/login')}>
          Return to login
        </Button>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, py: 2 }}>
        <CircularProgress />
        <Typography variant="body2" color="text.secondary">
          Confirming your account…
        </Typography>
      </Box>
    </AuthLayout>
  );
}
