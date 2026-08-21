import FolderIcon from '@mui/icons-material/Folder';
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf';
import type { NodeKind } from '../types/api';

export function ItemIcon({
  kind,
  fontSize = 'medium',
}: {
  kind: NodeKind;
  fontSize?: 'small' | 'medium' | 'large';
}) {
  return kind === 'FOLDER' ? (
    <FolderIcon fontSize={fontSize} color="primary" aria-label="Folder" />
  ) : (
    <PictureAsPdfIcon fontSize={fontSize} color="error" aria-label="PDF" />
  );
}
