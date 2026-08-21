import { useEffect, useState } from 'react';
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
} from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { deleteFolder, fetchFolderDeleteImpact } from '../../api/folders.api';
import { deleteFile } from '../../api/files.api';
import { getApiErrorMessage } from '../../api/http-client';
import { useUiStore } from '../../stores/ui.store';
import { formatBytes } from '../../utils/constants';

export function DeleteDialog({ listQueryKey }: { listQueryKey: readonly unknown[] }) {
  const target = useUiStore((s) => s.deleteTarget);
  const close = useUiStore((s) => s.closeDeleteDialog);
  const [error, setError] = useState('');
  const queryClient = useQueryClient();

  useEffect(() => {
    if (target) setError('');
  }, [target]);

  const impactQuery = useQuery({
    queryKey: ['delete-impact', target?.id],
    queryFn: () => fetchFolderDeleteImpact(target!.id),
    enabled: !!target && target.kind === 'FOLDER',
  });

  const mutation = useMutation({
    mutationFn: () => {
      if (!target) return Promise.resolve();
      return target.kind === 'FOLDER' ? deleteFolder(target.id) : deleteFile(target.id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: listQueryKey });
      close();
    },
    onError: (err) => setError(getApiErrorMessage(err)),
  });

  return (
    <Dialog open={!!target} onClose={close} fullWidth maxWidth="xs">
      <DialogTitle>Delete {target?.name}?</DialogTitle>
      <DialogContent>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}
        {target?.kind === 'FILE' ? (
          <DialogContentText>
            This file will be permanently deleted. This cannot be undone.
          </DialogContentText>
        ) : (
          <DialogContentText>
            This folder, every nested folder, and every nested PDF will be permanently deleted.
            {impactQuery.data && (
              <>
                {' '}
                This includes {impactQuery.data.descendantFolderCount} folder(s),{' '}
                {impactQuery.data.descendantFileCount} file(s), and{' '}
                {formatBytes(impactQuery.data.descendantReadySizeBytes)} of content.
              </>
            )}
          </DialogContentText>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={close}>Cancel</Button>
        <Button
          color="error"
          variant="contained"
          onClick={() => mutation.mutate()}
          disabled={mutation.isPending}
        >
          Delete
        </Button>
      </DialogActions>
    </Dialog>
  );
}
