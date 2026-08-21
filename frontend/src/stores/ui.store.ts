import { create } from 'zustand';
import type { NodeKind } from '../types/api';

export interface TargetItem {
  id: string;
  name: string;
  kind: NodeKind;
}

export interface ContextMenuState {
  mouseX: number;
  mouseY: number;
  item: TargetItem | null; // null means "blank area" context menu
}

interface UiState {
  newFolderDialogOpen: boolean;
  renameTarget: TargetItem | null;
  deleteTarget: TargetItem | null;
  shareTarget: TargetItem | { kind: 'DATA_ROOM' } | null;
  moveTarget: TargetItem | null;
  contextMenu: ContextMenuState | null;

  openNewFolderDialog: () => void;
  closeNewFolderDialog: () => void;
  openRenameDialog: (item: TargetItem) => void;
  closeRenameDialog: () => void;
  openDeleteDialog: (item: TargetItem) => void;
  closeDeleteDialog: () => void;
  openShareDialog: (target: TargetItem | { kind: 'DATA_ROOM' }) => void;
  closeShareDialog: () => void;
  openMoveDialog: (item: TargetItem) => void;
  closeMoveDialog: () => void;
  openContextMenu: (state: ContextMenuState) => void;
  closeContextMenu: () => void;
}

export const useUiStore = create<UiState>((set) => ({
  newFolderDialogOpen: false,
  renameTarget: null,
  deleteTarget: null,
  shareTarget: null,
  moveTarget: null,
  contextMenu: null,

  openNewFolderDialog: () => set({ newFolderDialogOpen: true }),
  closeNewFolderDialog: () => set({ newFolderDialogOpen: false }),
  openRenameDialog: (item) => set({ renameTarget: item }),
  closeRenameDialog: () => set({ renameTarget: null }),
  openDeleteDialog: (item) => set({ deleteTarget: item }),
  closeDeleteDialog: () => set({ deleteTarget: null }),
  openShareDialog: (target) => set({ shareTarget: target }),
  closeShareDialog: () => set({ shareTarget: null }),
  openMoveDialog: (item) => set({ moveTarget: item }),
  closeMoveDialog: () => set({ moveTarget: null }),
  openContextMenu: (state) => set({ contextMenu: state }),
  closeContextMenu: () => set({ contextMenu: null }),
}));
