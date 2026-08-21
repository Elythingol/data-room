import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Alert,
  Box,
  Button,
  Divider,
  IconButton,
  InputAdornment,
  Link,
  TextField,
  Typography,
} from '@mui/material';
import VisibilityIcon from '@mui/icons-material/Visibility';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';
import GoogleIcon from '@mui/icons-material/Google';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router';
import { AuthLayout } from '../layouts/AuthLayout';
import { supabase } from '../api/supabase-client';
import {
  loginSchema,
  registerSchema,
  type LoginValues,
  type RegisterValues,
} from '../features/auth/schemas';

type Mode = 'login' | 'register';

export function LoginPage() {
  const [mode, setMode] = useState<Mode>('login');
  const [formError, setFormError] = useState('');
  const [confirmationPending, setConfirmationPending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const next = (location.state as { next?: string } | null)?.next;

  const loginForm = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });
  const registerForm = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { email: '', password: '', confirmPassword: '' },
  });

  const switchMode = (nextMode: Mode) => {
    const email = mode === 'login' ? loginForm.getValues('email') : registerForm.getValues('email');
    setMode(nextMode);
    setFormError('');
    setConfirmationPending(false);
    if (nextMode === 'register') registerForm.setValue('email', email);
    else loginForm.setValue('email', email);
  };

  const onLogin = async (values: LoginValues) => {
    setFormError('');
    const { error } = await supabase.auth.signInWithPassword(values);
    if (error) {
      loginForm.setValue('password', '');
      setFormError('Incorrect email or password.');
      return;
    }
    navigate(next ?? '/data-rooms', { replace: true });
  };

  const onRegister = async (values: RegisterValues) => {
    setFormError('');
    const { error } = await supabase.auth.signUp({
      email: values.email,
      password: values.password,
      options: { emailRedirectTo: `${window.location.origin}/auth/confirm` },
    });
    if (error && error.message.toLowerCase().includes('rate limit')) {
      setFormError('Too many attempts. Please try again in a moment.');
      return;
    }
    // Same generic confirmation regardless of whether the address is already registered.
    setConfirmationPending(true);
  };

  // Shared so the password fields are identical in both modes.
  const passwordSlotProps = {
    input: {
      endAdornment: (
        <InputAdornment position="end">
          <IconButton
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            onClick={() => setShowPassword((v) => !v)}
            edge="end"
          >
            {showPassword ? <VisibilityOffIcon /> : <VisibilityIcon />}
          </IconButton>
        </InputAdornment>
      ),
    },
  };

  const onGoogle = async () => {
    setFormError('');
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/auth/confirm` },
    });
    if (error) setFormError('Could not start Google sign-in. Please try again.');
  };

  if (confirmationPending) {
    return (
      <AuthLayout>
        <Alert severity="info" sx={{ mb: 2 }}>
          Check your email to confirm your account.
        </Alert>
        <Button fullWidth onClick={() => switchMode('login')}>
          Return to login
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

      {mode === 'login' ? (
        <Box component="form" onSubmit={loginForm.handleSubmit(onLogin)} noValidate>
          <TextField
            fullWidth
            margin="normal"
            label="Email"
            type="email"
            autoComplete="email"
            error={!!loginForm.formState.errors.email}
            // Always render the helper line so an error does not push the form down.
            helperText={loginForm.formState.errors.email?.message ?? ' '}
            {...loginForm.register('email')}
          />
          <TextField
            fullWidth
            margin="normal"
            label="Password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            error={!!loginForm.formState.errors.password}
            helperText={loginForm.formState.errors.password?.message ?? ' '}
            slotProps={passwordSlotProps}
            {...loginForm.register('password')}
          />
          <Button
            type="submit"
            fullWidth
            variant="contained"
            size="large"
            disabled={loginForm.formState.isSubmitting}
            sx={{ mt: 2 }}
          >
            Log in
          </Button>
          <Box sx={{ textAlign: 'right', mt: 1 }}>
            <Link component={RouterLink} to="/forgot-password" variant="body2">
              Forgot password?
            </Link>
          </Box>
          <Divider sx={{ my: 2 }}>or</Divider>
          <Button
            fullWidth
            variant="outlined"
            size="large"
            startIcon={<GoogleIcon />}
            onClick={onGoogle}
            sx={{ mb: 2 }}
          >
            Continue with Google
          </Button>
          <Typography variant="body2" sx={{ textAlign: 'center' }}>
            New here?{' '}
            <Link
              component="button"
              type="button"
              // A <button> defaults to vertical-align: middle and would sit off the
              // baseline of the sentence it lives in.
              sx={{ verticalAlign: 'baseline' }}
              onClick={() => switchMode('register')}
            >
              Create account
            </Link>
          </Typography>
        </Box>
      ) : (
        <Box component="form" onSubmit={registerForm.handleSubmit(onRegister)} noValidate>
          <TextField
            fullWidth
            margin="normal"
            label="Email"
            type="email"
            autoComplete="email"
            error={!!registerForm.formState.errors.email}
            helperText={registerForm.formState.errors.email?.message ?? ' '}
            {...registerForm.register('email')}
          />
          <TextField
            fullWidth
            margin="normal"
            label="Password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            error={!!registerForm.formState.errors.password}
            helperText={registerForm.formState.errors.password?.message ?? ' '}
            slotProps={passwordSlotProps}
            {...registerForm.register('password')}
          />
          <TextField
            fullWidth
            margin="normal"
            label="Confirm password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            error={!!registerForm.formState.errors.confirmPassword}
            helperText={registerForm.formState.errors.confirmPassword?.message ?? ' '}
            slotProps={passwordSlotProps}
            {...registerForm.register('confirmPassword')}
          />
          <Button
            type="submit"
            fullWidth
            variant="contained"
            size="large"
            disabled={registerForm.formState.isSubmitting}
            sx={{ mt: 2 }}
          >
            Create account
          </Button>
          <Divider sx={{ my: 2 }}>or</Divider>
          <Button
            fullWidth
            variant="outlined"
            size="large"
            startIcon={<GoogleIcon />}
            onClick={onGoogle}
            sx={{ mb: 2 }}
          >
            Continue with Google
          </Button>
          <Typography variant="body2" sx={{ textAlign: 'center' }}>
            Already have an account?{' '}
            <Link
              component="button"
              type="button"
              // A <button> defaults to vertical-align: middle and would sit off the
              // baseline of the sentence it lives in.
              sx={{ verticalAlign: 'baseline' }}
              onClick={() => switchMode('login')}
            >
              Log in
            </Link>
          </Typography>
        </Box>
      )}
    </AuthLayout>
  );
}
