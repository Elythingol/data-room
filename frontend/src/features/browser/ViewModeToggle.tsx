import { ToggleButton, ToggleButtonGroup } from '@mui/material';
import ViewListIcon from '@mui/icons-material/ViewList';
import GridViewIcon from '@mui/icons-material/GridView';
import TableRowsIcon from '@mui/icons-material/TableRows';
import { useViewStore, type ItemViewMode } from '../../stores/view.store';

const OPTIONS: { value: ItemViewMode; label: string; icon: React.ReactNode }[] = [
  { value: 'list', label: 'List view', icon: <ViewListIcon fontSize="small" /> },
  { value: 'tiles', label: 'Tile view', icon: <GridViewIcon fontSize="small" /> },
  { value: 'details', label: 'Details view', icon: <TableRowsIcon fontSize="small" /> },
];

export function ViewModeToggle() {
  const viewMode = useViewStore((s) => s.viewMode);
  const setViewMode = useViewStore((s) => s.setViewMode);

  return (
    <ToggleButtonGroup
      size="small"
      exclusive
      value={viewMode}
      onChange={(_, next: ItemViewMode | null) => {
        // `next` is null when the active button is clicked again — keep the current view.
        if (next) setViewMode(next);
      }}
      aria-label="Item view"
    >
      {OPTIONS.map((option) => (
        // Not wrapped in <Tooltip>: ToggleButtonGroup passes selection props to its
        // direct children, and a Tooltip wrapper would swallow them.
        <ToggleButton
          key={option.value}
          value={option.value}
          aria-label={option.label}
          title={option.label}
        >
          {option.icon}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}
