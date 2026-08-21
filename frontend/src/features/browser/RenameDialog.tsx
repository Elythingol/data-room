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
import { renameFolder } from '../../api/folders.api';
import { renameFile } from '../../api/files.api';
import { getApiErrorMessage } from '../../api/http-client';
import { useUiStore } from '../../stores/ui.store';

export function RenameDialog({ listQueryKey }: { listQueryKey: readonly unknown[] }) {
  const target = useUiStore((s) => s.renameTarget);
  const close = useUiStore((s) => s.closeRenameDialog);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const queryClient = useQueryClient();

  useEffect(() => {
    if (target) {
      setName(target.name);
      setError('');
    }
  }, [target]);

  const mutation = useMutation({
    mutationFn: () => {
      if (!target) return Promise.resolve();
      return target.kind === 'FOLDER' ? renameFolder(target.id, name) : renameFile(target.id, name);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: listQueryKey });
      close();
    },
    onError: (err) => setError(getApiErrorMessage(err)),
  });

  const submit = () => {
    if (!name.trim()) {
      setError('Name is required');
      return;
    }
    if (target?.kind === 'FILE' && !/\.pdf$/i.test(name.trim())) {
      setError('File name must end in .pdf');
      return;
    }
    mutation.mutate();
  };

  return (
    <Dialog open={!!target} onClose={close} fullWidth maxWidth="xs">
      <DialogTitle>Rename {target?.name}</DialogTitle>
      <DialogContent>
        <TextField
          autoFocus
          fullWidth
          margin="dense"
          label="Name"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setError('');
          }}
          onFocus={(e) => e.target.select()}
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
          Save
        </Button>
      </DialogActions>
    </Dialog>
  );
}
