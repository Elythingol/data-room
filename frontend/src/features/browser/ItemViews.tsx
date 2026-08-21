import {
  Box,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemSecondaryAction,
  ListItemText,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import type { NodeSummary } from '../../types/api';
import { ItemIcon } from '../../components/ItemIcon';
import { formatBytes, formatDateTime } from '../../utils/constants';
import type { ItemViewMode } from '../../stores/view.store';

export interface ItemViewProps {
  items: NodeSummary[];
  /** Owners get the per-item actions menu; viewers get a read-only surface. */
  showActions: boolean;
  onOpen: (item: NodeSummary) => void;
  onItemContextMenu?: (event: React.MouseEvent, item: NodeSummary) => void;
  onItemActions?: (event: React.MouseEvent, item: NodeSummary) => void;
}

/** Files report their own size; folders report their whole subtree. */
const sizeText = (item: NodeSummary) =>
  item.sizeBytes === null ? undefined : formatBytes(item.sizeBytes);

function ActionsButton({
  item,
  onItemActions,
}: {
  item: NodeSummary;
  onItemActions: (event: React.MouseEvent, item: NodeSummary) => void;
}) {
  return (
    <IconButton
      aria-label={`More actions for ${item.name}`}
      onClick={(e) => {
        e.stopPropagation();
        onItemActions(e, item);
      }}
    >
      <MoreVertIcon fontSize="small" />
    </IconButton>
  );
}

function ListView({ items, showActions, onOpen, onItemContextMenu, onItemActions }: ItemViewProps) {
  return (
    <List sx={{ px: 1 }}>
      {items.map((item) => (
        <ListItemButton
          key={item.id}
          onClick={() => onOpen(item)}
          onContextMenu={(e) => onItemContextMenu?.(e, item)}
        >
          <ListItemIcon>
            <ItemIcon kind={item.kind} />
          </ListItemIcon>
          <ListItemText primary={item.name} secondary={sizeText(item)} />
          {showActions && onItemActions && (
            <ListItemSecondaryAction>
              <ActionsButton item={item} onItemActions={onItemActions} />
            </ListItemSecondaryAction>
          )}
        </ListItemButton>
      ))}
    </List>
  );
}

function TilesView({
  items,
  showActions,
  onOpen,
  onItemContextMenu,
  onItemActions,
}: ItemViewProps) {
  return (
    <Box
      sx={{
        px: 3,
        pb: 2,
        display: 'grid',
        gap: 2,
        gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))',
      }}
    >
      {items.map((item) => (
        <Paper
          key={item.id}
          variant="outlined"
          role="button"
          tabIndex={0}
          onClick={() => onOpen(item)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onOpen(item);
            }
          }}
          onContextMenu={(e) => onItemContextMenu?.(e, item)}
          sx={{
            position: 'relative',
            p: 2,
            cursor: 'pointer',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            gap: 1,
            transition: (theme) => theme.transitions.create(['border-color', 'box-shadow']),
            '&:hover, &:focus-visible': {
              borderColor: 'primary.main',
              boxShadow: 1,
            },
          }}
        >
          {showActions && onItemActions && (
            <Box sx={{ position: 'absolute', top: 4, right: 4 }}>
              <ActionsButton item={item} onItemActions={onItemActions} />
            </Box>
          )}
          <ItemIcon kind={item.kind} fontSize="large" />
          <Typography
            variant="body2"
            title={item.name}
            sx={{
              fontWeight: 500,
              width: '100%',
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
              wordBreak: 'break-word',
            }}
          >
            {item.name}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {item.kind === 'FOLDER'
              ? `Folder · ${sizeText(item) ?? '0 B'}`
              : (sizeText(item) ?? 'PDF')}
          </Typography>
        </Paper>
      ))}
    </Box>
  );
}

function DetailsView({
  items,
  showActions,
  onOpen,
  onItemContextMenu,
  onItemActions,
}: ItemViewProps) {
  return (
    <TableContainer sx={{ px: 1 }}>
      <Table size="small" aria-label="Items">
        <TableHead>
          <TableRow>
            <TableCell>Name</TableCell>
            <TableCell>Type</TableCell>
            <TableCell align="right">Size</TableCell>
            <TableCell>Created</TableCell>
            {showActions && <TableCell padding="checkbox" />}
          </TableRow>
        </TableHead>
        <TableBody>
          {items.map((item) => (
            <TableRow
              key={item.id}
              hover
              onClick={() => onOpen(item)}
              onContextMenu={(e) => onItemContextMenu?.(e, item)}
              sx={{ cursor: 'pointer' }}
            >
              <TableCell>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <ItemIcon kind={item.kind} fontSize="small" />
                  <span>{item.name}</span>
                </Box>
              </TableCell>
              <TableCell>{item.kind === 'FOLDER' ? 'Folder' : 'PDF'}</TableCell>
              <TableCell align="right">{sizeText(item) ?? '—'}</TableCell>
              <TableCell>{formatDateTime(item.createdAt)}</TableCell>
              {showActions && (
                <TableCell padding="checkbox">
                  {onItemActions && <ActionsButton item={item} onItemActions={onItemActions} />}
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

export function ItemView({ mode, ...props }: ItemViewProps & { mode: ItemViewMode }) {
  if (mode === 'tiles') return <TilesView {...props} />;
  if (mode === 'details') return <DetailsView {...props} />;
  return <ListView {...props} />;
}
