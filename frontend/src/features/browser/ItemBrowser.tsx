import { useCallback, useRef, useState } from 'react';
import { useDropzone } from 'react-dropzone';
import { Box, Button, Menu, MenuItem, Skeleton, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { useNavigate } from 'react-router';
import type { NodeSummary } from '../../types/api';
import { useUiStore, type TargetItem } from '../../stores/ui.store';
import { useViewStore } from '../../stores/view.store';
import { ItemActionsMenu } from './ItemActionsMenu';
import { ItemView } from './ItemViews';
import { ViewModeToggle } from './ViewModeToggle';
import { CommandBar } from './CommandBar';
import { NewFolderDialog } from './NewFolderDialog';
import { RenameDialog } from './RenameDialog';
import { DeleteDialog } from './DeleteDialog';
import { MoveDialog } from './MoveDialog';
import { ShareDialog } from '../sharing/ShareDialog';

interface ItemBrowserProps {
  dataRoomId: string;
  parentNodeId?: string; // undefined = Data Room root
  items: NodeSummary[];
  isOwner: boolean;
  isLoading: boolean;
  hasMore: boolean;
  onLoadMore: () => void;
  listQueryKey: readonly unknown[];
  onUploadFiles: (files: File[]) => void;
  emptyMessage?: string;
}

export function ItemBrowser({
  dataRoomId,
  parentNodeId,
  items,
  isOwner,
  isLoading,
  hasMore,
  onLoadMore,
  listQueryKey,
  onUploadFiles,
  emptyMessage,
}: ItemBrowserProps) {
  const navigate = useNavigate();
  const openContextMenu = useUiStore((s) => s.openContextMenu);
  const closeContextMenu = useUiStore((s) => s.closeContextMenu);
  const contextMenu = useUiStore((s) => s.contextMenu);
  const viewMode = useViewStore((s) => s.viewMode);
  const [itemMenu, setItemMenu] = useState<{
    item: TargetItem;
    anchor: { top: number; left: number };
  } | null>(null);
  const contextUploadInputRef = useRef<HTMLInputElement | null>(null);

  const onDrop = useCallback((accepted: File[]) => onUploadFiles(accepted), [onUploadFiles]);
  const { getRootProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'application/pdf': ['.pdf'] },
    noClick: true,
    disabled: !isOwner,
  });

  const openItem = (item: NodeSummary) => {
    if (item.kind === 'FOLDER') {
      navigate(`/data-rooms/${dataRoomId}/folders/${item.id}`);
    } else {
      navigate(`/files/${item.id}`);
    }
  };

  const handleBlankContextMenu = (e: React.MouseEvent) => {
    if (!isOwner) return;
    e.preventDefault();
    openContextMenu({ mouseX: e.clientX, mouseY: e.clientY, item: null });
  };

  const handleItemContextMenu = (e: React.MouseEvent, item: NodeSummary) => {
    if (!isOwner) return;
    e.preventDefault();
    e.stopPropagation();
    setItemMenu({
      item: { id: item.id, name: item.name, kind: item.kind },
      anchor: { top: e.clientY, left: e.clientX },
    });
  };

  return (
    <Box
      {...getRootProps()}
      onContextMenu={handleBlankContextMenu}
      sx={{ position: 'relative', minHeight: 300 }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 2,
          px: 3,
          py: 2,
        }}
      >
        {isOwner ? <CommandBar onUploadFiles={onUploadFiles} /> : <Box />}
        <ViewModeToggle />
      </Box>

      {isDragActive && (
        <Box
          sx={{
            position: 'absolute',
            inset: 0,
            bgcolor: (theme) => alpha(theme.palette.primary.main, 0.06),
            border: '2px dashed',
            borderColor: 'primary.main',
            zIndex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Typography variant="body1" color="primary">
            Drop PDF files to upload
          </Typography>
        </Box>
      )}

      {isLoading ? (
        <Box sx={{ px: 3 }}>
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} height={48} sx={{ mb: 1 }} />
          ))}
        </Box>
      ) : items.length === 0 ? (
        <Box sx={{ px: 3, py: 6, textAlign: 'center' }}>
          <Typography variant="body2" color="text.secondary">
            {emptyMessage ?? 'This folder is empty.'}
          </Typography>
        </Box>
      ) : (
        <ItemView
          mode={viewMode}
          items={items}
          showActions={isOwner}
          onOpen={openItem}
          onItemContextMenu={handleItemContextMenu}
          onItemActions={(e, item) =>
            setItemMenu({
              item: { id: item.id, name: item.name, kind: item.kind },
              anchor: { top: e.clientY, left: e.clientX },
            })
          }
        />
      )}

      {hasMore && (
        <Box sx={{ textAlign: 'center', py: 2 }}>
          <Button onClick={onLoadMore}>Load more</Button>
        </Box>
      )}

      <Menu
        open={!!contextMenu}
        onClose={closeContextMenu}
        anchorReference="anchorPosition"
        anchorPosition={
          contextMenu ? { top: contextMenu.mouseY, left: contextMenu.mouseX } : undefined
        }
      >
        <MenuItem
          onClick={() => {
            closeContextMenu();
            useUiStore.getState().openNewFolderDialog();
          }}
        >
          New folder
        </MenuItem>
        <MenuItem
          onClick={() => {
            closeContextMenu();
            contextUploadInputRef.current?.click();
          }}
        >
          Upload files
        </MenuItem>
      </Menu>
      <input
        ref={contextUploadInputRef}
        type="file"
        accept=".pdf,application/pdf"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files) onUploadFiles(Array.from(e.target.files));
          e.target.value = '';
        }}
      />

      <ItemActionsMenu
        anchorPosition={itemMenu?.anchor ?? null}
        item={itemMenu?.item ?? null}
        onClose={() => setItemMenu(null)}
      />

      <NewFolderDialog
        dataRoomId={dataRoomId}
        parentNodeId={parentNodeId}
        listQueryKey={listQueryKey}
      />
      <RenameDialog listQueryKey={listQueryKey} />
      <DeleteDialog listQueryKey={listQueryKey} />
      <MoveDialog dataRoomId={dataRoomId} listQueryKey={listQueryKey} />
      <ShareDialog dataRoomId={dataRoomId} />
    </Box>
  );
}
