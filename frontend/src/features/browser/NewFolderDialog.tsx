import { useEffect, useState } from 'react';
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
} from '@mui/material';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createFolder } from '../../api/folders.api';
import { getApiErrorMessage } from '../../api/http-client';
import { useUiStore } from '../../stores/ui.store';

interface NewFolderDialogProps {
  dataRoomId: string;
  parentNodeId?: string;
  listQueryKey: readonly unknown[];
}

export function NewFolderDialog({ dataRoomId, parentNodeId, listQueryKey }: NewFolderDialogProps) {
  const open = useUiStore((s) => s.newFolderDialogOpen);
  const close = useUiStore((s) => s.closeNewFolderDialog);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const queryClient = useQueryClient();

  useEffect(() => {
    if (open) {
      setName('');
      setError('');
    }
  }, [open]);

  const mutation = useMutation({
    mutationFn: () => createFolder({ dataRoomId, parentNodeId, name }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: listQueryKey });
      close();
    },
    onError: (err) => setError(getApiErrorMessage(err)),
  });

  const submit = () => {
    if (!name.trim()) {
      setError('Folder name is required');
      return;
    }
    mutation.mutate();
  };

  return (
    <Dialog open={open} onClose={close} fullWidth maxWidth="xs">
      <DialogTitle>New folder</DialogTitle>
      <DialogContent>
        <TextField
          autoFocus
          fullWidth
          margin="dense"
          label="Folder name"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setError('');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') submit();
          }}
          error={!!error}
          helperText={error}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={close}>Cancel</Button>
        <Button variant="contained" onClick={submit} disabled={mutation.isPending}>
          Create
        </Button>
      </DialogActions>
    </Dialog>
  );
}
