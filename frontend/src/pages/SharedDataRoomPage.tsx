import { useParams } from 'react-router';
import { AppShell } from '../layouts/AppShell';
import { DataRoomRootView } from '../features/browser/DataRoomRootView';

export function SharedDataRoomPage() {
  const { dataRoomId } = useParams<{ dataRoomId: string }>();
  if (!dataRoomId) return null;

  return (
    <AppShell>
      <DataRoomRootView dataRoomId={dataRoomId} showSharedWithMe={false} />
    </AppShell>
  );
}
