# FUNCTION-008: Nested Folder Navigation and Contents

- **Status:** Accepted
- **Date:** 2026-08-20

## Purpose

An authorized user can open a folder, browse only its direct children, and navigate through a hierarchy up to ten folder levels deep. Owners receive creation and item-management controls; recipients and public-link visitors receive a read-only view confined to their shared scope.

## Components

### Folder route and breadcrumb

- An authenticated folder uses `/data-rooms/:dataRoomId/folders/:folderId`. A public link uses a tokenized public route that never exposes the owner application shell.
- The fixed authenticated search bar remains above the page. The authorized breadcrumb appears below it and ends with the current folder.
- An owner breadcrumb begins at the Data Room. A recipient/public breadcrumb begins at the granted folder when its parents are not authorized.
- The page header shows the folder icon and current server-confirmed name.

### Direct-child browser

- The page lists only immediate children: folders first, then `READY` PDFs, ordered by canonical name and stable ID.
- Each page contains at most 50 items and uses an opaque keyset cursor. **Load more** appends the next page; page numbers and `OFFSET` are not used.
- A folder opens this same flow for that child. A PDF opens FUNCTION-006.
- Item menus follow FUNCTION-004. Viewer rows have no mutation menu.

### Owner command and context menus

- The owner sees **New folder** and **Upload** in the command bar.
- Right-clicking blank content space opens the equivalent **New folder** and **Upload files** menu.
- **New folder** creates a direct child of the current folder. **Upload** passes this folder as the target to FUNCTION-009.

## Behavior

1. NestJS authorizes the requested folder before returning its metadata, breadcrumb, direct-child page, or counters.
2. The client renders a loading skeleton and does not display stale content from another folder.
3. The listing query uses the folder ID as `parent_node_id`, requests 51 rows, returns at most 50, and emits the last ordering tuple as an opaque cursor when more exist.
4. Opening a child folder repeats the same access check and listing flow. The client never preloads a whole subtree.
5. The owner may create a folder when the resulting depth is at most 10, the parent has fewer than 25 direct folders, the owner has fewer than 1,000 active folders, and no sibling has the canonical name.
6. After a successful create, upload, rename, move, or delete, the affected page and server-owned counters refresh.

## States and edge cases

| Situation | Expected behavior |
| --- | --- |
| Loading | Show folder/page skeleton; do not expose previous-folder contents. |
| No direct children | Show a compact empty folder state; include creation actions only for the owner. |
| More than 50 direct children | Show the first page and **Load more** using the returned cursor. |
| Depth 10 reached | Hide/disable **New folder** with the limit explanation; a direct API attempt is rejected. |
| Direct folder/file quota reached | Reject only the relevant create/upload action and show the configured limit. |
| Name conflict | Keep the dialog or upload row recoverable and ask for another name. |
| Shared-folder recipient | Start breadcrumb at the granted scope; hide owner controls and parents. |
| Privacy boundary or revoked share | Deny the request and show a generic no-longer-available state. |
| Folder deleted while open | Return to the nearest still-authorized location, or **Shared With Me** when no ancestor is available. |
| Cursor became stale after mutation | Refresh the current folder from its first page rather than producing duplicate rows. |

## Acceptance criteria

- Folder pages display only direct children with folders before ready PDFs and never recursively load a subtree.
- Listings return at most 50 items per cursor page and remain stable without `OFFSET`.
- Breadcrumbs expose only authorized ancestors and begin at the shared scope for recipients/public visitors.
- Owners can create folders and start PDF uploads in the current folder; viewers cannot mutate content.
- Folder depth, sibling name, direct-child, and owner-folder limits are enforced by the server.
- Loading, empty, pagination, access-loss, deletion, conflict, and quota states behave as described.

## Related decisions

- [ADR-003: Backend Stack and Managed Services Decision](../Technical_decisions/ADR-003-backend-stack.md)
- [ADR-004: Data Room Database Schema and Capacity Limits](../Technical_decisions/ADR-004-data-room-database-schema.md)
- [FUNCTION-004: File and Folder Item Actions](./FUNCTION-004-file-and-folder-item-actions.md)
- [FUNCTION-009: Multiple PDF Upload](./FUNCTION-009-multiple-pdf-upload.md)

