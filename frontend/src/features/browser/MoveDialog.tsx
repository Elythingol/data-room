import { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Collapse,
} from '@mui/material';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import FolderIcon from '@mui/icons-material/Folder';
import HomeIcon from '@mui/icons-material/Home';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchFolderChildren } from '../../api/folders.api';
import { fetchDataRoomRoot } from '../../api/data-rooms.api';
import { moveFile } from '../../api/files.api';
import { getApiErrorMessage } from '../../api/http-client';
import { useUiStore } from '../../stores/ui.store';

function FolderTreeNode({
  dataRoomId,
  folderId,
  name,
  depth,
  selected,
  onSelect,
}: {
  dataRoomId: string;
  folderId: string;
  name: string;
  depth: number;
  selected: string | undefined;
  onSelect: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const childrenQuery = useQuery({
    queryKey: ['move-dialog-children', folderId],
    queryFn: () => fetchFolderChildren(folderId),
    enabled: expanded,
  });
  const subfolders = (childrenQuery.data?.items ?? []).filter((i) => i.kind === 'FOLDER');

  return (
    <>
      <ListItemButton
        selected={selected === folderId}
        onClick={() => onSelect(folderId)}
        sx={{ pl: 2 + depth * 2 }}
      >
        <IconButton
          size="small"
          onClick={(e) => {
            e.stopPropagation();
            setExpanded((v) => !v);
          }}
        >
          {expanded ? <ExpandMoreIcon fontSize="small" /> : <ChevronRightIcon fontSize="small" />}
        </IconButton>
        <ListItemIcon sx={{ minWidth: 32 }}>
          <FolderIcon fontSize="small" color="primary" />
        </ListItemIcon>
        <ListItemText primary={name} />
      </ListItemButton>
      <Collapse in={expanded} unmountOnExit>
        {subfolders.map((f) => (
          <FolderTreeNode
            key={f.id}
            dataRoomId={dataRoomId}
            folderId={f.id}
            name={f.name}
            depth={depth + 1}
            selected={selected}
            onSelect={onSelect}
          />
        ))}
      </Collapse>
    </>
  );
}

const ROOT_SENTINEL = 'ROOT';

export function MoveDialog({
  dataRoomId,
  listQueryKey,
}: {
  dataRoomId: string;
  listQueryKey: readonly unknown[];
}) {
  const target = useUiStore((s) => s.moveTarget);
  const close = useUiStore((s) => s.closeMoveDialog);
  const [destination, setDestination] = useState<string | undefined>(undefined);
  const [error, setError] = useState('');
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: () => moveFile(target!.id, destination === ROOT_SENTINEL ? undefined : destination),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: listQueryKey });
      close();
    },
    onError: (err) => setError(getApiErrorMessage(err)),
  });

  return (
    <Dialog open={!!target} onClose={close} fullWidth maxWidth="xs">
      <DialogTitle>Move {target?.name}</DialogTitle>
      <DialogContent>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}
        <List dense sx={{ maxHeight: 320, overflowY: 'auto' }}>
          <ListItemButton
            selected={destination === ROOT_SENTINEL}
            onClick={() => setDestination(ROOT_SENTINEL)}
          >
            <ListItemIcon sx={{ minWidth: 32 }}>
              <HomeIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText primary="Data Room root" />
          </ListItemButton>
          <RootFolders dataRoomId={dataRoomId} selected={destination} onSelect={setDestination} />
        </List>
      </DialogContent>
      <DialogActions>
        <Button onClick={close}>Cancel</Button>
        <Button
          variant="contained"
          disabled={!destination || mutation.isPending}
          onClick={() => mutation.mutate()}
        >
          Move here
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function RootFolders({
  dataRoomId,
  selected,
  onSelect,
}: {
  dataRoomId: string;
  selected: string | undefined;
  onSelect: (id: string) => void;
}) {
  const rootQuery = useQuery({
    queryKey: ['data-room-root-folders', dataRoomId],
    queryFn: () => fetchDataRoomRoot(dataRoomId),
  });
  const folders = (rootQuery.data?.page.items ?? []).filter((i) => i.kind === 'FOLDER');

  return (
    <Box>
      {folders.map((f) => (
        <FolderTreeNode
          key={f.id}
          dataRoomId={dataRoomId}
          folderId={f.id}
          name={f.name}
          depth={0}
          selected={selected}
          onSelect={onSelect}
        />
      ))}
    </Box>
  );
}
