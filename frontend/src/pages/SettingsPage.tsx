import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Alert,
  Box,
  Button,
  Chip,
  Divider,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  TextField,
  Typography,
} from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppShell } from '../layouts/AppShell';
import { ItemIcon } from '../components/ItemIcon';
import { useSession } from '../hooks/useSession';
import { supabase } from '../api/supabase-client';
import { changePasswordSchema, type ChangePasswordValues } from '../features/auth/schemas';
import {
  fetchMakePrivateImpact,
  fetchSharedByMe,
  makePrivate,
  revokePublicLink,
  revokeUserShare,
} from '../api/sharing.api';
import { getApiErrorMessage } from '../api/http-client';

function ChangePasswordSection() {
  const { session } = useSession();
  const isGoogleOnly =
    session?.user.app_metadata.provider === 'google' &&
    !session.user.identities?.some((i) => i.provider === 'email');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const form = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  if (isGoogleOnly) {
    return (
      <Alert severity="info">
        Google manages sign-in for this account. Password change is not available.
      </Alert>
    );
  }

  const onSubmit = async (values: ChangePasswordValues) => {
    setError('');
    setSuccess(false);
    const email = session?.user.email;
    if (!email) return;

    const reauth = await supabase.auth.signInWithPassword({
      email,
      password: values.currentPassword,
    });
    if (reauth.error) {
      setError('Current password is incorrect.');
      form.setValue('currentPassword', '');
      return;
    }

    const update = await supabase.auth.updateUser({ password: values.newPassword });
    if (update.error) {
      setError('That password could not be saved. Please choose a different password.');
      return;
    }

    await supabase.auth.signOut({ scope: 'others' });
    form.reset();
    setSuccess(true);
  };

  return (
    <Box component="form" onSubmit={form.handleSubmit(onSubmit)} noValidate sx={{ maxWidth: 420 }}>
      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}
      {success && (
        <Alert severity="success" sx={{ mb: 2 }}>
          Password updated. Other sessions have been signed out.
        </Alert>
      )}
      <TextField
        fullWidth
        margin="normal"
        label="Current password"
        type="password"
        autoComplete="current-password"
        error={!!form.formState.errors.currentPassword}
        helperText={form.formState.errors.currentPassword?.message}
        {...form.register('currentPassword')}
      />
      <TextField
        fullWidth
        margin="normal"
        label="New password"
        type="password"
        autoComplete="new-password"
        error={!!form.formState.errors.newPassword}
        helperText={form.formState.errors.newPassword?.message}
        {...form.register('newPassword')}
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
        variant="contained"
        disabled={form.formState.isSubmitting}
        sx={{ mt: 2 }}
      >
        Save new password
      </Button>
    </Box>
  );
}

function SharedByMeSection() {
  const query = useQuery({ queryKey: ['shared-by-me'], queryFn: fetchSharedByMe });
  const queryClient = useQueryClient();
  const [impactTarget, setImpactTarget] = useState<{
    dataRoomId: string;
    scopeNodeId: string | null;
  } | null>(null);
  const [error, setError] = useState('');

  const impactQuery = useQuery({
    queryKey: ['make-private-impact', impactTarget?.dataRoomId, impactTarget?.scopeNodeId],
    queryFn: () =>
      fetchMakePrivateImpact({
        dataRoomId: impactTarget!.dataRoomId,
        scopeNodeId: impactTarget?.scopeNodeId ?? undefined,
      }),
    enabled: !!impactTarget,
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['shared-by-me'] });
  };

  const revokeLinkMutation = useMutation({
    mutationFn: (grantId: string) => revokePublicLink(grantId),
    onSuccess: refresh,
    onError: (err) => setError(getApiErrorMessage(err)),
  });
  const revokeRecipientMutation = useMutation({
    mutationFn: (grantId: string) => revokeUserShare(grantId),
    onSuccess: refresh,
    onError: (err) => setError(getApiErrorMessage(err)),
  });
  const makePrivateMutation = useMutation({
    mutationFn: (scope: { dataRoomId: string; scopeNodeId?: string }) => makePrivate(scope),
    onSuccess: () => {
      setImpactTarget(null);
      refresh();
    },
    onError: (err) => setError(getApiErrorMessage(err)),
  });

  if (!query.data || query.data.length === 0) {
    return (
      <Typography variant="body2" color="text.secondary">
        No active shares
      </Typography>
    );
  }

  return (
    <Box>
      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>
          {error}
        </Alert>
      )}
      <List>
        {query.data.map((group) => (
          <ListItem
            key={`${group.dataRoomId}:${group.scopeNodeId ?? 'room'}`}
            divider
            alignItems="flex-start"
            sx={{ flexDirection: 'column', alignItems: 'stretch' }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, width: '100%' }}>
              <ListItemIcon sx={{ minWidth: 32 }}>
                {group.kind === 'DATA_ROOM' ? null : (
                  <ItemIcon kind={group.kind} fontSize="small" />
                )}
              </ListItemIcon>
              <ListItemText primary={group.name} />
              <Button
                size="small"
                color="error"
                onClick={() =>
                  setImpactTarget({ dataRoomId: group.dataRoomId, scopeNodeId: group.scopeNodeId })
                }
              >
                Make private
              </Button>
            </Box>
            <Box sx={{ pl: 5, display: 'flex', flexWrap: 'wrap', gap: 1 }}>
              {group.publicLink && (
                <Chip
                  label="Public link — Revoke"
                  size="small"
                  onDelete={() => revokeLinkMutation.mutate(group.publicLink!.grantId)}
                />
              )}
              {group.recipients.map((r) => (
                <Chip
                  key={r.grantId}
                  label={r.displayName ?? r.email}
                  size="small"
                  onDelete={() => revokeRecipientMutation.mutate(r.grantId)}
                />
              ))}
            </Box>
          </ListItem>
        ))}
      </List>

      {impactTarget && (
        <Alert
          severity="warning"
          sx={{ mt: 2 }}
          action={
            <Box sx={{ display: 'flex', gap: 1 }}>
              <Button size="small" onClick={() => setImpactTarget(null)}>
                Cancel
              </Button>
              <Button
                size="small"
                color="error"
                onClick={() =>
                  makePrivateMutation.mutate({
                    dataRoomId: impactTarget.dataRoomId,
                    scopeNodeId: impactTarget.scopeNodeId ?? undefined,
                  })
                }
              >
                Confirm
              </Button>
            </Box>
          }
        >
          {impactQuery.data
            ? `This will revoke ${impactQuery.data.activeGrantsToRevoke} active grant(s) covering ${impactQuery.data.descendantFolderCount} folder(s) and ${impactQuery.data.descendantFileCount} file(s).`
            : 'Loading impact…'}
        </Alert>
      )}
    </Box>
  );
}

export function SettingsPage() {
  return (
    <AppShell>
      <Box sx={{ px: 3, py: 4, maxWidth: 720 }}>
        <Typography variant="h5" sx={{ mb: 3, fontWeight: 700 }}>
          Settings
        </Typography>
        <Typography variant="subtitle1" sx={{ mb: 1, fontWeight: 600 }}>
          Change password
        </Typography>
        <ChangePasswordSection />
        <Divider sx={{ my: 4 }} />
        <Typography variant="subtitle1" sx={{ mb: 1, fontWeight: 600 }}>
          Shared by me
        </Typography>
        <SharedByMeSection />
      </Box>
    </AppShell>
  );
}
