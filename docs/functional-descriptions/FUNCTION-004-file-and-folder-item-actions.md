# FUNCTION-004: File and Folder Item Actions

- **Status:** Accepted
- **Date:** 2026-08-20

## Purpose

Every visible folder and ready PDF file has a clear type-specific icon and a consistent owner-only way to create, rename, move where supported, or permanently delete it. Deleting a folder removes every file and folder recursively inside it. A folder is created through the command bar or context menu; a file is created only by uploading a PDF. The product never creates an empty file because only PDF documents are supported.

## Components

### Top breadcrumb navigation

- Navigation is displayed as a breadcrumb at the top of every authenticated folder or file context, below the fixed global search bar and above the item/content area.
- The normal breadcrumb is **Data Room › ancestor folder(s) › current folder/file**. The Data Room and each ancestor are links; the current item is text with `aria-current="page"`.
- At the Data Room root, the breadcrumb contains only the Data Room name. A long path collapses middle ancestors into an accessible overflow control while retaining the current item and immediate parent.
- A recipient opening a private or public folder share sees the breadcrumb start at the shared folder. It never exposes unshared parents, siblings, or a private Data Room root. A shared PDF shows the permitted scope only.
- Breadcrumb labels use the current server-confirmed names. They update after a successful rename and are never reconstructed from Storage object keys.

### Item identity and actions

- Folder rows/cards use a folder icon; PDF file rows/cards use a PDF-document icon. Each icon is accompanied by the item name and a visible or accessible type label.
- The owner can open an item action menu with a three-dot **More actions** button or by right-clicking the item. Both triggers expose the same menu.
- The menu contains **Rename**, **Share**, and **Delete** for folders and ready PDFs. A ready PDF also contains **Move**, as defined in [FUNCTION-010](./FUNCTION-010-file-move.md); folder moves are outside the MVP.
- A viewer can open an item but does not receive rename or delete controls. The API independently verifies authorization for every mutation.

### Creation entry points

- **New folder** is available from the parent folder’s command bar or from its blank-space context menu, as established by [FUNCTION-003](./FUNCTION-003-data-room-root-home-and-creation-actions.md). It creates a folder directly under that parent.
- **Upload** starts [FUNCTION-009](./FUNCTION-009-multiple-pdf-upload.md) for the current folder. A ready PDF is shown only after that upload flow completes successfully.
- There is no **New file** action and no blank document type.

### Rename dialog

- **Rename** opens a modal dialog naming the selected item and providing one required name field. The existing name is selected for quick replacement.
- A folder accepts a valid folder name. A file name must remain a PDF filename ending in `.pdf`; rename changes metadata only and never changes the uploaded document’s media type or bytes.
- The dialog has **Save** and **Cancel** actions. `Escape` or Cancel closes it without changing the item.

### Delete confirmation dialog

- **Delete** opens a destructive confirmation dialog. It names the exact selected item and uses a visually destructive **Delete** action plus **Cancel**.
- For a PDF, the dialog says that the file will be permanently deleted.
- For a folder, the dialog states that the folder, every nested folder, and every nested PDF will be permanently deleted. It shows the authoritative descendant folder count, file count, and total ready-file size when available.
- The MVP has no recycle bin or undo period. A completed deletion cannot be restored through the product.

## Behavior

### Create a folder or PDF file

1. The owner opens the relevant parent folder and uses **New folder** to create a direct child, or **Upload** to start a PDF upload targeted to that parent.
2. The server checks ownership, the canonical sibling-name rule, and the applicable direct-child and owner quotas.
3. A successfully created folder or completed PDF upload appears in the parent listing with its corresponding folder or PDF icon.
4. A failed create/upload does not leave a misleading ready item in the listing. Upload-specific retry and progress behavior is defined separately.

### Navigate with breadcrumbs

1. The client receives the authorized ancestor path with the current folder/file metadata and renders it at the top of the page.
2. Selecting a linked Data Room or ancestor navigates to that authorized folder context. The current breadcrumb item is not a link.
3. After a rename, the client refreshes the affected breadcrumb from the server-confirmed path instead of patching a potentially stale local hierarchy.
4. If access to any path scope is removed, the client does not expose that scope in the breadcrumb. It shows an access/no-longer-available state and returns the user to the nearest still-authorized location.

### Rename an item

1. The user opens the item action menu and selects **Rename**.
2. The dialog rejects an empty, invalid, or conflicting name before submission where possible. It compares names using the same canonical sibling-name rule used at creation.
3. On Save, the API confirms current ownership and atomically checks the same parent for a conflicting file or folder name.
4. On success, the list, breadcrumb where relevant, and global-search metadata show the new name. A folder rename does not rename its descendants; a PDF rename does not move or copy its object in Supabase Storage.
5. A server-detected conflict, access loss, or validation failure keeps the dialog open with the entered value and a specific inline error.

### Delete an item

1. The user selects **Delete** from the item action menu.
2. The client requests the current deletion summary before the confirmation dialog for a folder; displayed subtree counts and size are therefore not guessed from stale client data.
3. The user explicitly confirms **Delete**. The API rechecks ownership and executes the hard deletion transaction.
4. Deleting a folder removes its complete subtree, updates ancestor statistics, and invalidates all shares scoped to the deleted nodes. Deleting a PDF removes its metadata and corresponding private Storage object.
5. On success, the item disappears from the current list, the server-backed counters refresh, and a short completion announcement is shown.
6. If the currently open folder is deleted by its owner, the next access check shows that it is no longer available and returns the viewer to the nearest accessible ancestor or Data Room root.

## States and edge cases

| Situation | Expected behavior |
| --- | --- |
| Viewer or non-owner | Hide mutation actions; if a stale action is attempted, the API denies it and the client refreshes access state. |
| Same name is chosen for a file and folder under one parent | Reject it: file and folder names share one sibling namespace. |
| Folder name is empty/invalid | Keep rename dialog open with an inline error. |
| PDF rename removes or changes `.pdf` | Reject it; the user must supply a valid PDF filename. |
| Another user creates the same name while rename dialog is open | The server returns a conflict; preserve the proposed name and ask the user to choose another. |
| Folder has descendants | Confirmation shows subtree impact and requires explicit destructive confirmation. |
| File or folder is shared | Deletion makes its scoped shares and public links unavailable because the target no longer exists. |
| Delete is cancelled | Nothing changes. |
| Storage deletion fails after metadata mutation | The user sees the item removed; the backend logs the orphaned private object for the documented manual cleanup path. |
| Current folder is deleted while being viewed | Show a no-longer-available message and redirect to an accessible parent/root. |
| Shared-folder viewer follows a breadcrumb | Breadcrumb begins at the shared folder; no unshared parent is rendered or reachable. |
| A renamed ancestor is visible | Refresh the path so every breadcrumb label uses the current server-confirmed name. |
| Network/server error | Preserve the rename input or keep the delete dialog open; do not report success until the server confirms it. |

## User flow

```mermaid
flowchart TD
    A[Folder or PDF item] --> B{Current user is owner?}
    B -- No --> C[Open/view only]
    B -- Yes --> D[More actions or item right-click]
    D --> E{Choose action}
    E --> F[Rename]
    F --> G[Validate sibling name]
    G --> H[Save metadata rename]
    E --> I[Delete]
    I --> J{Folder?}
    J -- Yes --> K[Show subtree counts and permanent-delete warning]
    J -- No --> L[Show PDF permanent-delete warning]
    K --> M[Confirm deletion]
    L --> M
    M --> N[Hard delete and refresh parent]
```

## Acceptance criteria

- Every visible folder has a folder icon and every ready PDF has a PDF-document icon, each paired with accessible text.
- Every authenticated folder/file context displays an accessible breadcrumb at the top. It permits navigation only to authorized ancestors and starts at the shared scope for a recipient or public visitor.
- Owners can reach the same **Rename** and **Delete** actions through an item menu or item right-click; viewers cannot mutate items.
- A ready PDF exposes the owner-only **Move** action and follows FUNCTION-010; folder move is not offered in the MVP.
- Folders are created only through **New folder** and PDF files only through successful upload; empty files are not supported.
- Rename rejects empty, invalid, and sibling-conflicting names. A file rename cannot change it into a non-PDF file or move/copy its bytes.
- Folder deletion clearly warns that the entire nested subtree is permanently deleted and displays server-derived impact counts; PDF deletion clearly warns that it is permanent.
- Confirmation is required before a hard deletion. Cancel leaves all data unchanged.
- A successful mutation refreshes the relevant listing and counters; access, conflict, concurrent, and network errors do not create a false success state.
- Deleting a shared item makes its scoped shares unavailable, and a user viewing a deleted folder is returned to an accessible location.

## Related decisions

- [ADR-003: Backend Stack and Managed Services Decision](../Technical_decisions/ADR-003-backend-stack.md)
- [ADR-004: Data Room Database Schema and Capacity Limits](../Technical_decisions/ADR-004-data-room-database-schema.md)
- [FUNCTION-003: Data Room Root Home and Creation Actions](./FUNCTION-003-data-room-root-home-and-creation-actions.md)
- [FUNCTION-005: File and Folder Sharing](./FUNCTION-005-file-and-folder-sharing.md)
- [FUNCTION-008: Nested Folder Navigation and Contents](./FUNCTION-008-nested-folder-navigation-and-contents.md)
- [FUNCTION-009: Multiple PDF Upload](./FUNCTION-009-multiple-pdf-upload.md)
- [FUNCTION-010: File Move](./FUNCTION-010-file-move.md)
