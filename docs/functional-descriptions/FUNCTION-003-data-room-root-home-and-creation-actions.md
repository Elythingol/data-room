# FUNCTION-003: Data Room Root Home and Creation Actions

- **Status:** Accepted
- **Date:** 2026-08-20

## Purpose

The authenticated Data Room home shows the logical root of the current user's default Data Room: its direct folders and ready PDF files. From that root, the owner can create a folder or begin an upload without first navigating into another folder. When the user has incoming active shares, the home also shows a separate **Shared With Me** section.

This description covers the root browser and the entry points for folder creation and upload. Nested-folder browsing is defined in [FUNCTION-008](./FUNCTION-008-nested-folder-navigation-and-contents.md), and complete upload behavior is defined in [FUNCTION-009](./FUNCTION-009-multiple-pdf-upload.md).

## Components

### Application layout

- The fixed global search bar from [FUNCTION-002](./FUNCTION-002-global-file-and-folder-search.md) remains at the top of the authenticated application shell.
- Below it, the root page displays the current Data Room name, a root breadcrumb, and a command bar. The root breadcrumb identifies the Data Room itself and has no parent-folder link.
- The content area displays direct root children only: folders first, followed by ready PDF files, each ordered by name. It does not recursively render descendants.
- Every folder uses a folder icon; every file uses a PDF-document icon. Each row or card includes its name and type. Additional metadata such as last modified time may be shown when available.

### My Files and Shared With Me

- The owned root content is labeled **My Files**. It contains only the current user’s own Data Room root items; shared content is never mixed into this section.
- **Shared With Me** is a separate section that appears only when the user has one or more active incoming folder/file shares. It lists the shared entry points, not every descendant of a shared folder.
- A shared folder entry opens at that shared folder; a shared PDF entry opens that PDF. Each entry identifies its owner and/or source Data Room when available, so it cannot be mistaken for an owned file.
- When there are no active incoming shares, the **Shared With Me** section is omitted completely. The page does not render an empty shared state and never substitutes **My Files** content into that section.

### Azure-style command bar

- The command bar is always visible for the owner and uses clear labeled actions rather than icon-only controls.
- **New** opens a small menu containing **New folder**.
- **Upload** opens the browser file picker for PDF files. It may accept multiple files, but upload validation, progress, conflicts, and completion belong to the upload functional description.
- A viewer sees only content covered by an active share and does not see enabled creation or upload controls.

### Root context menu

- Right-clicking an unoccupied area of the root content pane opens a context menu at the pointer position.
- The context menu offers the same actions as the command bar: **New folder** and **Upload files**. This gives users a familiar file-manager interaction without making right-click the only way to create content.
- The menu closes after an action, `Escape`, a click outside it, or navigation.
- Right-clicking an existing folder or file opens that item’s action menu as defined in [FUNCTION-004](./FUNCTION-004-file-and-folder-item-actions.md). This root-page description does not define those item actions.

### New-folder dialog

- **New folder** opens a small modal dialog with a required folder-name input, **Create**, and **Cancel**.
- The input is focused on open. Leading and trailing whitespace is removed before validation; the entered display name is preserved otherwise.
- The user can submit with **Create** or Enter. Cancel and `Escape` close the dialog without creating anything.

## Behavior

### Root loading and browsing

1. When the user reaches the Data Room home, the client loads only the current Data Room’s direct root children and root statistics. It also requests the user’s active incoming share entry points. Neither request recursively loads every descendant.
2. The page displays a loading skeleton until the root response arrives.
3. Folders and ready PDFs appear in the documented order under **My Files**. If incoming shares exist, their entry points appear only under **Shared With Me**. A folder opens FUNCTION-008 and a PDF opens FUNCTION-006.
4. If the root changes because of a successful creation or upload completion, the client refreshes the root list and counters from the server rather than modifying quota counts optimistically.

### Creating a root folder

1. The user selects **New folder** from the command bar or root context menu.
2. The dialog validates that the trimmed name is not empty and does not conflict with an existing direct root child under the Data Room’s canonical name rules.
3. The client sends the create request with no parent node, which explicitly means the current Data Room root.
4. The API confirms that the user is still the owner, that the direct-root folder limit has not been reached, and that the owner-wide active-folder quota allows the creation.
5. On success, the dialog closes, the new folder appears in the root listing, and focus moves to the created folder row/card with a short success announcement.
6. On a conflict, validation, quota, or permission error, the dialog stays open, preserves the entered name, and presents an actionable inline error.

### Starting an upload from the root

1. The user selects **Upload** or **Upload files** from the root context menu.
2. The browser file picker opens with PDF files as its accepted type and returns to the root page after selection.
3. The selected files are handed to [FUNCTION-009](./FUNCTION-009-multiple-pdf-upload.md) with the current Data Room root as the target. This page does not duplicate that flow’s progress, conflict, size, type, or completion behavior.
4. The API still authorizes the target and enforces the configured root file quota before an upload reservation is created.

## States and edge cases

| Situation | Expected behavior |
| --- | --- |
| Root is loading | Show a content skeleton; command actions remain unavailable until the current Data Room and permission are known. |
| Root has no direct children | Show an empty state explaining that this is the Data Room root, with **New folder** and **Upload** calls to action for the owner. |
| No incoming shares | Omit **Shared With Me** entirely. Do not show an empty panel and do not display **My Files** items in its place. |
| Incoming share is revoked/deleted | Remove it from **Shared With Me** on the next refresh; selecting a stale entry shows access no longer available. |
| Viewer opens a shared Data Room root | Show accessible content; hide or disable creation and upload actions. A server-side permission check remains mandatory. |
| Folder name is blank | Keep the dialog open and show a required-name error. |
| Duplicate root name | Keep the dialog open and show that a file or folder with that name already exists at this level. |
| Direct-root folder limit reached | Prevent creation and show the configured 25-folder limit. |
| Owner-wide folder limit reached | Prevent creation and show that the account’s active-folder limit has been reached. |
| Root file limit reached | The upload flow explains that the root has reached its configured 250 active-file limit. |
| Ownership changes while dialog/menu is open | The API rejects the action; close the menu, retain safe dialog input, and explain that owner access is no longer available. |
| Right-click on an existing item | Do not use the root context menu; reserve the interaction for future item actions. |
| Network/server failure | Keep the root content or dialog input available, show a retryable non-sensitive error, and do not claim the action succeeded. |

## User flow

```mermaid
flowchart TD
    A[Open current Data Room home] --> B[Load direct root children]
    B --> C{Current user is owner?}
    C -- No --> D[Browse accessible root content]
    C -- Yes --> E{Choose action}
    E --> F[Command bar: New folder or Upload]
    E --> G[Right-click empty root area]
    G --> H[Root context menu]
    H --> F
    F --> I{New folder?}
    I -- Yes --> J[Validate name and quota]
    J --> K[Create root folder]
    K --> L[Refresh root list and focus new folder]
    I -- No --> M[Open PDF file picker]
    M --> N[Hand files to upload flow with root target]
```

## Acceptance criteria

- The authenticated home displays the direct root contents of the current Data Room under **My Files**, with folders before ready PDF files and no recursive descendant list.
- Active incoming shares appear only in a separate **Shared With Me** section. When none exist, that section is absent and never falls back to showing **My Files**.
- The page contains a labeled Azure-style command bar with **New folder** and **Upload** entry points for the owner.
- Right-clicking empty root space opens a context menu with the same creation and upload actions.
- Both ways of creating a folder use the same dialog, validation, permission checks, and server-side quota checks.
- New root folders use the current Data Room root as their parent target, appear after success, and never bypass name-conflict or folder quotas.
- Upload entry points target the Data Room root and hand off to, rather than redefine, the upload flow.
- Viewers cannot create folders or start uploads, and no client state bypasses server-side authorization.
- Empty, loading, conflict, quota, access-loss, and network-error states behave as described.

## Related decisions

- [ADR-003: Backend Stack and Managed Services Decision](../Technical_decisions/ADR-003-backend-stack.md)
- [ADR-004: Data Room Database Schema and Capacity Limits](../Technical_decisions/ADR-004-data-room-database-schema.md)
- [FUNCTION-002: Global File and Folder Search](./FUNCTION-002-global-file-and-folder-search.md)
- [FUNCTION-006: PDF File Viewer](./FUNCTION-006-pdf-file-viewer.md)
- [FUNCTION-008: Nested Folder Navigation and Contents](./FUNCTION-008-nested-folder-navigation-and-contents.md)
- [FUNCTION-009: Multiple PDF Upload](./FUNCTION-009-multiple-pdf-upload.md)
- [FUNCTION-011: Default Data Room and Data Room Sharing](./FUNCTION-011-default-data-room-and-sharing.md)
