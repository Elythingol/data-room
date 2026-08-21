import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Box, Button, CircularProgress, TextField, Typography } from '@mui/material';
import { useNavigate, useSearchParams } from 'react-router';
import { AuthLayout } from '../layouts/AuthLayout';
import { supabase } from '../api/supabase-client';
import { completePasswordRecovery } from '../api/auth.api';
import { getApiErrorMessage } from '../api/http-client';
import { resetPasswordSchema, type ResetPasswordValues } from '../features/auth/schemas';

type Status = 'pending' | 'ready' | 'invalid';

export function AuthRecoveryPage() {
  const [status, setStatus] = useState<Status>('pending');
  const [formError, setFormError] = useState('');
  const [searchParams] = useSearchParams();
  const requestId = searchParams.get('requestId');
  const navigate = useNavigate();

  const form = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: '', confirmPassword: '' },
  });

  useEffect(() => {
    let cancelled = false;

    const { data: subscription } = supabase.auth.onAuthStateChange((event, session) => {
      if (cancelled) return;
      if (event === 'PASSWORD_RECOVERY' || session) setStatus('ready');
    });

    supabase.auth.getSession().then(({ data }) => {
      if (!cancelled && data.session) setStatus('ready');
    });

    const timeout = setTimeout(() => {
      if (!cancelled) setStatus((s) => (s === 'pending' ? 'invalid' : s));
    }, 6000);

    return () => {
      cancelled = true;
      subscription.subscription.unsubscribe();
      clearTimeout(timeout);
    };
  }, []);

  const onSubmit = async (values: ResetPasswordValues) => {
    setFormError('');
    const { error } = await supabase.auth.updateUser({ password: values.password });
    if (error) {
      setFormError('That password could not be saved. Please choose a different password.');
      return;
    }
    if (requestId) {
      try {
        await completePasswordRecovery(requestId);
      } catch (err) {
        // Non-fatal: the password change itself already succeeded.
        console.warn('Could not mark recovery request complete', getApiErrorMessage(err));
      }
    }
    await supabase.auth.signOut();
    navigate('/login', { replace: true, state: { resetSuccess: true } });
  };

  if (status === 'pending') {
    return (
      <AuthLayout>
        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, py: 2 }}>
          <CircularProgress />
          <Typography variant="body2" color="text.secondary">
            Verifying your reset link…
          </Typography>
        </Box>
      </AuthLayout>
    );
  }

  if (status === 'invalid') {
    return (
      <AuthLayout>
        <Alert severity="error" sx={{ mb: 2 }}>
          This reset link is invalid or expired.
        </Alert>
        <Button fullWidth variant="contained" onClick={() => navigate('/forgot-password')}>
          Request a new link
        </Button>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      {formError && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {formError}
        </Alert>
      )}
      <Box component="form" onSubmit={form.handleSubmit(onSubmit)} noValidate>
        <TextField
          fullWidth
          margin="normal"
          label="New password"
          type="password"
          autoComplete="new-password"
          error={!!form.formState.errors.password}
          helperText={form.formState.errors.password?.message}
          {...form.register('password')}
        />
        <TextField
          fullWidth
          margin="normal"
          label="Confirm new password"
          type="password"
          autoComplete="new-password"
          error={!!form.formState.errors.confirmPassword}
          helperText={form.formState.errors.confirmPassword?.message}
          {...form.register('confirmPassword')}
        />
        <Button
          type="submit"
          fullWidth
          variant="contained"
          size="large"
          disabled={form.formState.isSubmitting}
          sx={{ mt: 2 }}
        >
          Save new password
        </Button>
      </Box>
    </AuthLayout>
  );
}
