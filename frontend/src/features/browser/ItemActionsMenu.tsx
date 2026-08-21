import { Menu, MenuItem, ListItemIcon, ListItemText } from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import ShareIcon from '@mui/icons-material/Share';
import DeleteIcon from '@mui/icons-material/Delete';
import DriveFileMoveIcon from '@mui/icons-material/DriveFileMove';
import type { TargetItem } from '../../stores/ui.store';
import { useUiStore } from '../../stores/ui.store';

interface ItemActionsMenuProps {
  anchorPosition: { top: number; left: number } | null;
  item: TargetItem | null;
  onClose: () => void;
}

export function ItemActionsMenu({ anchorPosition, item, onClose }: ItemActionsMenuProps) {
  const openRenameDialog = useUiStore((s) => s.openRenameDialog);
  const openDeleteDialog = useUiStore((s) => s.openDeleteDialog);
  const openShareDialog = useUiStore((s) => s.openShareDialog);
  const openMoveDialog = useUiStore((s) => s.openMoveDialog);

  if (!item) return null;

  const handle = (action: () => void) => {
    action();
    onClose();
  };

  return (
    <Menu
      open={!!anchorPosition}
      onClose={onClose}
      anchorReference="anchorPosition"
      anchorPosition={anchorPosition ?? undefined}
    >
      <MenuItem onClick={() => handle(() => openRenameDialog(item))}>
        <ListItemIcon>
          <EditIcon fontSize="small" />
        </ListItemIcon>
        <ListItemText>Rename</ListItemText>
      </MenuItem>
      <MenuItem onClick={() => handle(() => openShareDialog(item))}>
        <ListItemIcon>
          <ShareIcon fontSize="small" />
        </ListItemIcon>
        <ListItemText>Share</ListItemText>
      </MenuItem>
      {item.kind === 'FILE' && (
        <MenuItem onClick={() => handle(() => openMoveDialog(item))}>
          <ListItemIcon>
            <DriveFileMoveIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>Move</ListItemText>
        </MenuItem>
      )}
      <MenuItem onClick={() => handle(() => openDeleteDialog(item))} sx={{ color: 'error.main' }}>
        <ListItemIcon>
          <DeleteIcon fontSize="small" color="error" />
        </ListItemIcon>
        <ListItemText>Delete</ListItemText>
      </MenuItem>
    </Menu>
  );
}
