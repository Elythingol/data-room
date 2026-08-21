import { Box, IconButton, LinearProgress, Paper, Typography, Collapse } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import RefreshIcon from '@mui/icons-material/Refresh';
import { formatBytes } from '../../utils/constants';
import type { UploadItem } from '../../stores/upload-queue.store';

const STATUS_LABEL: Record<UploadItem['status'], string> = {
  QUEUED: 'Waiting…',
  REQUESTING_URL: 'Preparing…',
  UPLOADING: 'Uploading…',
  FINALIZING: 'Finishing…',
  COMPLETE: 'Done',
  FAILED: 'Failed',
  CANCELLED: 'Cancelled',
};

interface UploadPanelProps {
  items: UploadItem[];
  open: boolean;
  onClose: () => void;
  onRetry: (localId: string) => void;
  onCancel: (localId: string) => void;
}

export function UploadPanel({ items, open, onClose, onRetry, onCancel }: UploadPanelProps) {
  if (items.length === 0) return null;

  return (
    <Collapse in={open}>
      <Paper
        elevation={4}
        sx={{
          position: 'fixed',
          bottom: 16,
          right: 16,
          width: 360,
          maxHeight: 400,
          overflowY: 'auto',
          zIndex: 1300,
        }}
      >
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            px: 2,
            py: 1,
          }}
        >
          <Typography variant="subtitle2">Uploads</Typography>
          <IconButton size="small" onClick={onClose} aria-label="Close upload panel">
            <CloseIcon fontSize="small" />
          </IconButton>
        </Box>
        {items.map((item) => (
          <Box
            key={item.localId}
            sx={{ px: 2, py: 1, borderTop: '1px solid', borderColor: 'divider' }}
          >
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Typography variant="body2" noWrap sx={{ maxWidth: 200 }}>
                {item.file.name}
              </Typography>
              <Typography
                variant="caption"
                color={item.status === 'FAILED' ? 'error' : 'text.secondary'}
              >
                {STATUS_LABEL[item.status]}
              </Typography>
            </Box>
            <Typography variant="caption" color="text.secondary">
              {formatBytes(item.file.size)}
            </Typography>
            {(item.status === 'UPLOADING' ||
              item.status === 'REQUESTING_URL' ||
              item.status === 'FINALIZING') && (
              <LinearProgress variant="determinate" value={item.progress} sx={{ mt: 0.5 }} />
            )}
            {item.status === 'FAILED' && (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 0.5 }}>
                <Typography variant="caption" color="error" sx={{ flexGrow: 1 }}>
                  {item.error}
                </Typography>
                <IconButton
                  size="small"
                  onClick={() => onRetry(item.localId)}
                  aria-label="Retry upload"
                >
                  <RefreshIcon fontSize="small" />
                </IconButton>
              </Box>
            )}
            {(item.status === 'QUEUED' || item.status === 'UPLOADING') && (
              <IconButton
                size="small"
                onClick={() => onCancel(item.localId)}
                aria-label="Cancel upload"
              >
                <CloseIcon fontSize="small" />
              </IconButton>
            )}
          </Box>
        ))}
      </Paper>
    </Collapse>
  );
}
