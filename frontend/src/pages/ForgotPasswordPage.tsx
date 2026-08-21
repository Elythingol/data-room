import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Box, Button, Link, TextField, Typography } from '@mui/material';
import { Link as RouterLink } from 'react-router';
import { AuthLayout } from '../layouts/AuthLayout';
import { requestPasswordRecovery } from '../api/auth.api';
import { forgotPasswordSchema, type ForgotPasswordValues } from '../features/auth/schemas';

const RESEND_COOLDOWN_SECONDS = 30;

export function ForgotPasswordPage() {
  const [submitted, setSubmitted] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const form = useForm<ForgotPasswordValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  useEffect(
    () => () => {
      if (timerRef.current) clearInterval(timerRef.current);
    },
    [],
  );

  const startCooldown = () => {
    setCooldown(RESEND_COOLDOWN_SECONDS);
    timerRef.current = setInterval(() => {
      setCooldown((c) => {
        if (c <= 1 && timerRef.current) clearInterval(timerRef.current);
        return Math.max(c - 1, 0);
      });
    }, 1000);
  };

  const onSubmit = async (values: ForgotPasswordValues) => {
    await requestPasswordRecovery(values.email);
    setSubmitted(true);
    startCooldown();
  };

  return (
    <AuthLayout>
      {!submitted ? (
        <>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Enter your account email and we will send you a reset link.
          </Typography>
          <Box component="form" onSubmit={form.handleSubmit(onSubmit)} noValidate>
            <TextField
              fullWidth
              margin="normal"
              label="Email"
              type="email"
              autoComplete="email"
              error={!!form.formState.errors.email}
              helperText={form.formState.errors.email?.message}
              {...form.register('email')}
            />
            <Button
              type="submit"
              fullWidth
              variant="contained"
              size="large"
              disabled={form.formState.isSubmitting}
              sx={{ mt: 2 }}
            >
              Send reset link
            </Button>
          </Box>
        </>
      ) : (
        <>
          <Alert severity="info" sx={{ mb: 2 }}>
            If an account exists for this email, we have sent a reset link.
          </Alert>
          <Button
            fullWidth
            variant="outlined"
            disabled={cooldown > 0}
            onClick={() => form.handleSubmit(onSubmit)()}
            sx={{ mb: 2 }}
          >
            {cooldown > 0 ? `Resend available in ${cooldown}s` : 'Resend link'}
          </Button>
        </>
      )}
      <Box sx={{ textAlign: 'center' }}>
        <Link component={RouterLink} to="/login" variant="body2">
          Return to login
        </Link>
      </Box>
    </AuthLayout>
  );
}
