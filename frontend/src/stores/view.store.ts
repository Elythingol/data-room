import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type ItemViewMode = 'list' | 'tiles' | 'details';

interface ViewState {
  viewMode: ItemViewMode;
  setViewMode: (mode: ItemViewMode) => void;
}

/** Browsing preference, remembered per browser like the Azure portal's view picker. */
export const useViewStore = create<ViewState>()(
  persist(
    (set) => ({
      viewMode: 'list',
      setViewMode: (viewMode) => set({ viewMode }),
    }),
    { name: 'data-room-view-mode' },
  ),
);
