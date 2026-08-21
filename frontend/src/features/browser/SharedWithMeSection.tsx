import { Box, List, ListItemButton, ListItemIcon, ListItemText, Typography } from '@mui/material';
import FolderIcon from '@mui/icons-material/Folder';
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf';
import MeetingRoomIcon from '@mui/icons-material/MeetingRoom';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { fetchSharedWithMe } from '../../api/sharing.api';

export function SharedWithMeSection() {
  const query = useQuery({ queryKey: ['shared-with-me'], queryFn: fetchSharedWithMe });
  const navigate = useNavigate();

  if (!query.data || query.data.length === 0) return null;

  return (
    <Box sx={{ mt: 4 }}>
      <Typography variant="subtitle1" sx={{ px: 3, fontWeight: 600 }}>
        Shared With Me
      </Typography>
      <List sx={{ px: 1 }}>
        {query.data.map((entry) => (
          <ListItemButton
            key={entry.grantId}
            onClick={() => {
              if (entry.kind === 'DATA_ROOM') navigate(`/data-rooms/${entry.dataRoomId}`);
              else if (entry.kind === 'FOLDER')
                navigate(`/data-rooms/${entry.dataRoomId}/folders/${entry.scopeNodeId}`);
              else navigate(`/files/${entry.scopeNodeId}`);
            }}
          >
            <ListItemIcon>
              {entry.kind === 'FOLDER' && <FolderIcon color="primary" />}
              {entry.kind === 'FILE' && <PictureAsPdfIcon color="error" />}
              {entry.kind === 'DATA_ROOM' && <MeetingRoomIcon color="primary" />}
            </ListItemIcon>
            <ListItemText primary={entry.name} secondary={`Shared by ${entry.ownerDisplayName}`} />
          </ListItemButton>
        ))}
      </List>
    </Box>
  );
}
