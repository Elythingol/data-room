import { useCallback, useEffect, useRef } from 'react';
import axios from 'axios';
import { useUploadQueueStore, type UploadItem } from '../../stores/upload-queue.store';
import { createUploadSession, completeUpload, cancelUpload } from '../../api/files.api';
import { getApiErrorMessage } from '../../api/http-client';
import { toNameKey, isValidPdfFileName } from '../../utils/name-key';
import {
  ALLOWED_MEDIA_TYPE,
  MAX_CONCURRENT_UPLOADS,
  MAX_FILE_SIZE_BYTES,
  MAX_UPLOAD_BATCH,
} from '../../utils/constants';

interface UseUploadQueueOptions {
  dataRoomId: string;
  parentNodeId?: string;
  onUploaded: () => void;
}

export function useUploadQueue({ dataRoomId, parentNodeId, onUploaded }: UseUploadQueueOptions) {
  const enqueue = useUploadQueueStore((s) => s.enqueue);
  const patchItem = useUploadQueueStore((s) => s.patchItem);
  const items = useUploadQueueStore((s) => s.items);
  const panelOpen = useUploadQueueStore((s) => s.panelOpen);
  const setPanelOpen = useUploadQueueStore((s) => s.setPanelOpen);

  // startFile and processQueue are mutually recursive; a ref breaks the cycle
  // so each useCallback can declare its real, exhaustive dependency list.
  const processQueueRef = useRef<() => void>(() => undefined);

  const startFile = useCallback(
    async (item: UploadItem) => {
      patchItem(item.localId, { status: 'REQUESTING_URL' });
      try {
        const session = await createUploadSession({
          dataRoomId,
          parentNodeId,
          fileName: item.file.name,
          declaredSize: item.file.size,
          declaredType: item.file.type || ALLOWED_MEDIA_TYPE,
        });
        patchItem(item.localId, {
          status: 'UPLOADING',
          fileNodeId: session.fileNodeId,
          uploadSessionId: session.uploadSessionId,
        });

        await axios.put(session.signedUrl, item.file, {
          headers: { 'Content-Type': ALLOWED_MEDIA_TYPE },
          onUploadProgress: (event) => {
            const progress = event.total ? Math.round((event.loaded / event.total) * 100) : 0;
            patchItem(item.localId, { progress });
          },
        });

        patchItem(item.localId, { status: 'FINALIZING' });
        await completeUpload(session.uploadSessionId);
        patchItem(item.localId, { status: 'COMPLETE', progress: 100 });
        onUploaded();
      } catch (err) {
        patchItem(item.localId, { status: 'FAILED', error: getApiErrorMessage(err) });
      } finally {
        processQueueRef.current();
      }
    },
    [dataRoomId, parentNodeId, patchItem, onUploaded],
  );

  const processQueue = useCallback(() => {
    const state = useUploadQueueStore.getState();
    const active = state.items.filter((i) =>
      ['REQUESTING_URL', 'UPLOADING', 'FINALIZING'].includes(i.status),
    );
    const queued = state.items.filter((i) => i.status === 'QUEUED');
    const slots = MAX_CONCURRENT_UPLOADS - active.length;
    queued.slice(0, Math.max(slots, 0)).forEach((item) => void startFile(item));
  }, [startFile]);

  useEffect(() => {
    processQueueRef.current = processQueue;
  }, [processQueue]);

  const addFiles = useCallback(
    (files: File[]): string | null => {
      const currentBatchNames = new Set<string>();
      let overflowMessage: string | null = null;

      const limited = files.slice(0, MAX_UPLOAD_BATCH);
      if (files.length > MAX_UPLOAD_BATCH) {
        overflowMessage = `Only the first ${MAX_UPLOAD_BATCH} files were queued; the batch limit is ${MAX_UPLOAD_BATCH} files.`;
      }

      const accepted: File[] = [];
      for (const file of limited) {
        const nameKey = toNameKey(file.name);
        if (!isValidPdfFileName(file.name) || file.type !== ALLOWED_MEDIA_TYPE) continue;
        if (file.size <= 0 || file.size > MAX_FILE_SIZE_BYTES) continue;
        if (currentBatchNames.has(nameKey)) continue;
        currentBatchNames.add(nameKey);
        accepted.push(file);
      }

      enqueue(accepted);
      setTimeout(processQueue, 0);
      return overflowMessage;
    },
    [enqueue, processQueue],
  );

  const retry = useCallback(
    (localId: string) => {
      patchItem(localId, { status: 'QUEUED', progress: 0, error: null });
      setTimeout(processQueue, 0);
    },
    [patchItem, processQueue],
  );

  const cancel = useCallback(
    async (localId: string) => {
      const item = useUploadQueueStore.getState().items.find((i) => i.localId === localId);
      if (!item) return;
      if (item.uploadSessionId && item.status !== 'COMPLETE') {
        try {
          await cancelUpload(item.uploadSessionId);
        } catch {
          // best-effort; the row still leaves the active queue locally
        }
      }
      patchItem(localId, { status: 'CANCELLED' });
    },
    [patchItem],
  );

  return { items, panelOpen, setPanelOpen, addFiles, retry, cancel };
}
