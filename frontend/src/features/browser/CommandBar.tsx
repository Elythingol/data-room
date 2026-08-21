import { useRef, useState } from 'react';
import { Box, Button, Menu, MenuItem } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import UploadIcon from '@mui/icons-material/UploadFile';
import { useUiStore } from '../../stores/ui.store';

export function CommandBar({ onUploadFiles }: { onUploadFiles: (files: File[]) => void }) {
  const openNewFolderDialog = useUiStore((s) => s.openNewFolderDialog);
  const [newMenuAnchor, setNewMenuAnchor] = useState<HTMLElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  return (
    // Spacing is owned by the toolbar row in ItemBrowser.
    <Box sx={{ display: 'flex', gap: 1 }}>
      <Button
        startIcon={<AddIcon />}
        variant="outlined"
        onClick={(e) => setNewMenuAnchor(e.currentTarget)}
      >
        New
      </Button>
      <Menu anchorEl={newMenuAnchor} open={!!newMenuAnchor} onClose={() => setNewMenuAnchor(null)}>
        <MenuItem
          onClick={() => {
            setNewMenuAnchor(null);
            openNewFolderDialog();
          }}
        >
          New folder
        </MenuItem>
      </Menu>
      <Button
        startIcon={<UploadIcon />}
        variant="contained"
        onClick={() => fileInputRef.current?.click()}
      >
        Upload
      </Button>
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,application/pdf"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files) onUploadFiles(Array.from(e.target.files));
          e.target.value = '';
        }}
      />
    </Box>
  );
}
