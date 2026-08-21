import { Breadcrumbs, Link, Typography } from '@mui/material';
import { Link as RouterLink } from 'react-router';
import type { BreadcrumbEntry } from '../types/api';

interface AppBreadcrumbsProps {
  dataRoomId: string;
  dataRoomName: string;
  ancestors: BreadcrumbEntry[]; // does not include the current item
  currentName: string;
  linkPrefix?: string; // for public routes, e.g. `/public/${token}`
}

export function AppBreadcrumbs({
  dataRoomId,
  dataRoomName,
  ancestors,
  currentName,
  linkPrefix,
}: AppBreadcrumbsProps) {
  const rootHref = linkPrefix ? `${linkPrefix}/root` : '/data-rooms';
  const folderHref = (id: string) =>
    linkPrefix ? `${linkPrefix}/folders/${id}` : `/data-rooms/${dataRoomId}/folders/${id}`;

  return (
    <Breadcrumbs aria-label="breadcrumb" sx={{ px: 3, py: 1.5 }}>
      {!linkPrefix && (
        <Link component={RouterLink} to={rootHref} underline="hover" color="inherit">
          {dataRoomName}
        </Link>
      )}
      {ancestors.map((a) => (
        <Link
          key={a.id}
          component={RouterLink}
          to={folderHref(a.id)}
          underline="hover"
          color="inherit"
        >
          {a.name}
        </Link>
      ))}
      <Typography color="text.primary" aria-current="page">
        {currentName}
      </Typography>
    </Breadcrumbs>
  );
}
