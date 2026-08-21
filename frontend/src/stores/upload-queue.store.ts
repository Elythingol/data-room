import { create } from 'zustand';

export type UploadStatus =
  'QUEUED' | 'REQUESTING_URL' | 'UPLOADING' | 'FINALIZING' | 'COMPLETE' | 'FAILED' | 'CANCELLED';

export interface UploadItem {
  localId: string;
  file: File;
  status: UploadStatus;
  progress: number;
  error: string | null;
  fileNodeId: string | null;
  uploadSessionId: string | null;
}

interface UploadQueueState {
  panelOpen: boolean;
  items: UploadItem[];
  setPanelOpen: (open: boolean) => void;
  enqueue: (files: File[]) => UploadItem[];
  patchItem: (localId: string, patch: Partial<UploadItem>) => void;
  removeItem: (localId: string) => void;
  clearFinished: () => void;
}

export const useUploadQueueStore = create<UploadQueueState>((set, get) => ({
  panelOpen: false,
  items: [],
  setPanelOpen: (open) => set({ panelOpen: open }),
  enqueue: (files) => {
    const newItems: UploadItem[] = files.map((file) => ({
      localId: crypto.randomUUID(),
      file,
      status: 'QUEUED',
      progress: 0,
      error: null,
      fileNodeId: null,
      uploadSessionId: null,
    }));
    set({ items: [...get().items, ...newItems], panelOpen: true });
    return newItems;
  },
  patchItem: (localId, patch) =>
    set({
      items: get().items.map((item) => (item.localId === localId ? { ...item, ...patch } : item)),
    }),
  removeItem: (localId) => set({ items: get().items.filter((item) => item.localId !== localId) }),
  clearFinished: () =>
    set({
      items: get().items.filter(
        (item) => item.status !== 'COMPLETE' && item.status !== 'CANCELLED',
      ),
    }),
}));
