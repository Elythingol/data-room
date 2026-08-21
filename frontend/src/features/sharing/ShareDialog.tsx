import { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  InputAdornment,
  List,
  ListItem,
  ListItemText,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createPublicLink,
  createUserShares,
  fetchShareState,
  revokePublicLink,
  revokeUserShare,
} from '../../api/sharing.api';
import { getApiErrorMessage } from '../../api/http-client';
import { useUiStore } from '../../stores/ui.store';
import { ItemIcon } from '../../components/ItemIcon';

export function ShareDialog({ dataRoomId }: { dataRoomId: string }) {
  const target = useUiStore((s) => s.shareTarget);
  const close = useUiStore((s) => s.closeShareDialog);
  const [tab, setTab] = useState<'public' | 'people'>('public');
  const [emailInput, setEmailInput] = useState('');
  const [pendingEmails, setPendingEmails] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const queryClient = useQueryClient();

  const scopeNodeId = target && 'id' in target ? target.id : undefined;
  const scope = { dataRoomId, scopeNodeId };
  const isOpen = !!target;

  const stateQuery = useQuery({
    queryKey: ['share-state', dataRoomId, scopeNodeId ?? 'room'],
    queryFn: () => fetchShareState(scope),
    enabled: isOpen,
  });

  const handleClose = () => {
    setPendingEmails([]);
    setEmailInput('');
    setError('');
    setTab('public');
    close();
  };

  const createLinkMutation = useMutation({
    mutationFn: () => createPublicLink(scope),
    onSuccess: () => stateQuery.refetch(),
    onError: (err) => setError(getApiErrorMessage(err)),
  });

  const revokeLinkMutation = useMutation({
    mutationFn: (grantId: string) => revokePublicLink(grantId),
    onSuccess: () => stateQuery.refetch(),
  });

  const shareMutation = useMutation({
    mutationFn: () => createUserShares(scope, pendingEmails),
    onSuccess: () => {
      setPendingEmails([]);
      stateQuery.refetch();
    },
    onError: (err) => setError(getApiErrorMessage(err)),
  });

  const removeRecipientMutation = useMutation({
    mutationFn: (grantId: string) => revokeUserShare(grantId),
    onSuccess: () => stateQuery.refetch(),
  });

  const addEmailChip = () => {
    const trimmed = emailInput.trim().replace(/,$/, '');
    if (trimmed && /\S+@\S+\.\S+/.test(trimmed) && !pendingEmails.includes(trimmed)) {
      setPendingEmails([...pendingEmails, trimmed]);
    }
    setEmailInput('');
  };

  const copyLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard denied: the link remains visible and selectable manually.
    }
  };

  const isNodeTarget = (t: typeof target): t is import('../../stores/ui.store').TargetItem =>
    !!t && (t.kind === 'FOLDER' || t.kind === 'FILE');
  const itemLabel = isNodeTarget(target) ? target.name : 'Data Room';

  return (
    <Dialog open={isOpen} onClose={handleClose} fullWidth maxWidth="sm">
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        {isNodeTarget(target) && <ItemIcon kind={target.kind} fontSize="small" />}
        Share {itemLabel}
      </DialogTitle>
      <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ px: 3 }}>
        <Tab value="public" label="Public link" />
        <Tab value="people" label="People with access" />
      </Tabs>
      <DialogContent>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>
            {error}
          </Alert>
        )}
        {copied && (
          <Alert severity="success" sx={{ mb: 2 }}>
            Link copied
          </Alert>
        )}

        {tab === 'public' &&
          (stateQuery.data?.publicLink ? (
            <Box>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                Anyone with this link can view.
              </Typography>
              <TextField
                fullWidth
                value={stateQuery.data.publicLink.url}
                slotProps={{
                  input: {
                    readOnly: true,
                    endAdornment: (
                      <InputAdornment position="end">
                        <IconButton
                          onClick={() => copyLink(stateQuery.data!.publicLink!.url)}
                          aria-label="Copy link"
                        >
                          <ContentCopyIcon fontSize="small" />
                        </IconButton>
                      </InputAdornment>
                    ),
                  },
                }}
              />
              <Button
                color="error"
                sx={{ mt: 2 }}
                onClick={() => revokeLinkMutation.mutate(stateQuery.data!.publicLink!.grantId)}
              >
                Revoke public link
              </Button>
            </Box>
          ) : (
            <Box>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Anyone with the link will be able to view this{' '}
                {isNodeTarget(target) ? target.kind.toLowerCase() : 'data room'}.
              </Typography>
              <Button
                variant="contained"
                onClick={() => createLinkMutation.mutate()}
                disabled={createLinkMutation.isPending}
              >
                Create public link
              </Button>
            </Box>
          ))}

        {tab === 'people' && (
          <Box>
            <TextField
              fullWidth
              label="Add people by email"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ',') {
                  e.preventDefault();
                  addEmailChip();
                }
              }}
              onBlur={addEmailChip}
              sx={{ mb: 1 }}
            />
            {pendingEmails.length > 0 && (
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 2 }}>
                {pendingEmails.map((email) => (
                  <Chip
                    key={email}
                    label={email}
                    onDelete={() => setPendingEmails(pendingEmails.filter((e) => e !== email))}
                  />
                ))}
                <Button
                  size="small"
                  variant="contained"
                  onClick={() => shareMutation.mutate()}
                  disabled={shareMutation.isPending}
                >
                  Share with people
                </Button>
              </Box>
            )}
            <List dense>
              {stateQuery.data?.recipients.map((recipient) => (
                <ListItem
                  key={recipient.grantId}
                  secondaryAction={
                    <Button
                      size="small"
                      color="error"
                      onClick={() => removeRecipientMutation.mutate(recipient.grantId)}
                    >
                      Remove access
                    </Button>
                  }
                >
                  <ListItemText
                    primary={recipient.displayName ?? recipient.email}
                    secondary={recipient.email}
                  />
                </ListItem>
              ))}
              {stateQuery.data && stateQuery.data.recipients.length === 0 && (
                <Typography variant="body2" color="text.secondary" sx={{ py: 1 }}>
                  No one has access yet.
                </Typography>
              )}
            </List>
          </Box>
        )}
      </DialogContent>
      <DialogActions>
        <Button
          onClick={() => {
            handleClose();
            queryClient.invalidateQueries({ queryKey: ['shared-by-me'] });
          }}
        >
          Done
        </Button>
      </DialogActions>
    </Dialog>
  );
}
