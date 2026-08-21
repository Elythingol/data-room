import { Box, Button, Skeleton, Typography } from '@mui/material';
import { useNavigate } from 'react-router';
import type { NodeSummary } from '../../types/api';
import { useViewStore } from '../../stores/view.store';
import { ItemView } from './ItemViews';
import { ViewModeToggle } from './ViewModeToggle';

interface PublicItemListProps {
  token: string;
  items: NodeSummary[];
  isLoading: boolean;
  hasMore: boolean;
  onLoadMore: () => void;
}

export function PublicItemList({
  token,
  items,
  isLoading,
  hasMore,
  onLoadMore,
}: PublicItemListProps) {
  const navigate = useNavigate();
  const viewMode = useViewStore((s) => s.viewMode);

  if (isLoading) {
    return (
      <Box sx={{ px: 3 }}>
        {[1, 2, 3].map((i) => (
          <Skeleton key={i} height={48} sx={{ mb: 1 }} />
        ))}
      </Box>
    );
  }

  if (items.length === 0) {
    return (
      <Box sx={{ px: 3, py: 6, textAlign: 'center' }}>
        <Typography variant="body2" color="text.secondary">
          This folder is empty.
        </Typography>
      </Box>
    );
  }

  return (
    <>
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', px: 3, py: 2 }}>
        <ViewModeToggle />
      </Box>
      <ItemView
        mode={viewMode}
        items={items}
        showActions={false}
        onOpen={(item) =>
          navigate(
            item.kind === 'FOLDER'
              ? `/public/${token}/folders/${item.id}`
              : `/public/${token}/files/${item.id}`,
          )
        }
      />
      {hasMore && (
        <Box sx={{ textAlign: 'center', py: 2 }}>
          <Button onClick={onLoadMore}>Load more</Button>
        </Box>
      )}
    </>
  );
}
