import { Box, CircularProgress } from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { fetchDataRooms } from '../api/data-rooms.api';
import { AppShell } from '../layouts/AppShell';
import { DataRoomRootView } from '../features/browser/DataRoomRootView';

export function DataRoomHomePage() {
  const dataRoomsQuery = useQuery({ queryKey: ['data-rooms'], queryFn: fetchDataRooms });
  const dataRoomId = dataRoomsQuery.data?.[0]?.id;

  if (dataRoomsQuery.isLoading || !dataRoomId) {
    return (
      <AppShell>
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
          <CircularProgress />
        </Box>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <DataRoomRootView dataRoomId={dataRoomId} showSharedWithMe />
    </AppShell>
  );
}
