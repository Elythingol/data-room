# FUNCTION-002: Global File and Folder Search

- **Status:** Accepted
- **Date:** 2026-08-20

## Purpose

An authenticated user can find any folder or PDF file they are permitted to access without first navigating through a Data Room tree. Search is intentionally limited to file and folder names. It does not search PDF contents and does not define the separate folder-review or file-review experiences.

## Components

### Fixed global search bar

- The authenticated application shell contains one search bar fixed at the top of the viewport on every Data Room page. Page content reserves header space so it is never hidden beneath the fixed bar.
- The bar is not shown on login, registration, password-recovery, or public-link pages because no authenticated global collection is available there.
- It has a search icon, an accessible label, placeholder text such as “Search files and folders”, and a clear control when text is present.
- The search bar is global: it searches across all Data Rooms owned by the user and all active shares available to them. It is not limited to the folder or Data Room currently open.

### Result panel

- A panel directly below the fixed search bar contains the results for the current query. It overlays the current page without navigating away from it.
- Every folder result has a folder icon; every file result has a PDF-document icon. Icons are paired with text and never carry the meaning alone.
- Each result shows its name, a visible type label (**Folder** or **PDF**), the Data Room name, and a breadcrumb path. This distinguishes items with identical names.
- The panel shows at most **50** results. When more matches exist, it says “Showing the first 50 results. Refine your search.” It has no load-more or unbounded-results action.
- Selecting a folder opens [FUNCTION-008](./FUNCTION-008-nested-folder-navigation-and-contents.md). Selecting a PDF opens [FUNCTION-006](./FUNCTION-006-pdf-file-viewer.md). Search itself does not preload either destination.

## Behavior

### Query timing and scope

1. A query is normalized for matching by trimming surrounding spaces and comparing case-insensitively. The display text remains unchanged in the input.
2. A query shorter than two non-space characters does not make a search request. The panel explains that at least two characters are needed.
3. After every qualifying input change, the frontend waits exactly **two seconds** before it sends the search request. Each keystroke restarts that two-second delay.
4. When the user continues typing, clears the input, navigates away, or selects a result, the pending delay and any in-flight response are cancelled or ignored.
5. The request searches only accessible folder names and `READY` PDF file names. It never returns pending uploads, failed uploads, revoked shares, private items owned by another user, or metadata that would reveal their existence.
6. The server returns no more than 50 best matches. Exact and prefix name matches are shown before less-specific contains matches; ties remain stable by name.

### Result lifecycle

1. Before the two-character threshold is reached, no search request runs and prior results close.
2. During the two-second waiting period, the panel indicates that search will start after typing stops; it does not display stale results for the new query.
3. While a request is running, the panel shows a compact loading state.
4. A successful request replaces the panel with the current query’s results, an empty state, or the capped-results message.
5. An empty result shows “No files or folders match this search” and keeps the query available for refinement.
6. A server or network failure shows a non-sensitive error and a **Retry** action for the unchanged query.
7. The clear control, `Escape`, and clicking outside the panel close the result panel. Clearing also cancels all pending work.

## User flow

```mermaid
flowchart TD
    A[Authenticated user on any Data Room page] --> B[Type at least two characters]
    B --> C[Wait 2 seconds without another change]
    C --> D[Search accessible file and folder names]
    D --> E{Matches?}
    E -- No --> F[Show empty state]
    E -- Yes, up to 50 --> G[Show typed results with folder or PDF icon]
    E -- More than 50 --> H[Show first 50 and refine message]
    G --> I{Select type}
    H --> I
    I -- Folder --> J[Folder review destination]
    I -- PDF --> K[File review destination]
```

## States and edge cases

| Situation | Expected behavior |
| --- | --- |
| User is unauthenticated | Global search is absent; protected routes redirect to login. |
| One character or whitespace-only query | No request; panel asks for at least two characters or remains closed. |
| User types continuously | The two-second delay restarts for every input change. |
| Slow response for an older query | It is ignored and can never overwrite newer-query results. |
| No matches | Empty state; current query remains editable. |
| More than 50 matches | Display only 50; explain that the user must refine the query. |
| Matching name in several locations | Each result shows its Data Room and breadcrumb path. |
| File is still uploading or failed | It is excluded from results. |
| Share is revoked while panel is open | The next search omits the item; selecting a stale result is access-checked and shows an access/no-longer-available message if denied. |
| Network or server error | Keep the query; show retry; do not expose server details or inaccessible metadata. |
| User clicks a result | Cancel current search UI and navigate to the authorized folder page or PDF viewer. |

## Acceptance criteria

- Every authenticated Data Room page keeps the global search bar fixed at the top; authentication and public-link pages do not show it.
- The search waits two full seconds after the final qualifying input change before requesting results.
- The server is not called for queries below two non-space characters, and stale responses never replace newer results.
- Search includes only accessible folders and ready PDF files across owned and actively shared Data Rooms.
- Folder and PDF results use distinct visible icons, include type labels and paths, and navigate to the appropriate review destination.
- A response never shows more than 50 results; a larger result set instructs the user to refine the query.
- Empty, waiting, loading, error, clear, and revoked-access states behave as described.
- Search does not define, preload, or render the folder-review or file-review content.

## Related decisions

- [ADR-002: Frontend Stack Decision](../Technical_decisions/ADR-002-frontend-stack.md)
- [ADR-003: Backend Stack and Managed Services Decision](../Technical_decisions/ADR-003-backend-stack.md)
- [ADR-004: Data Room Database Schema and Capacity Limits](../Technical_decisions/ADR-004-data-room-database-schema.md)
- [FUNCTION-006: PDF File Viewer](./FUNCTION-006-pdf-file-viewer.md)
- [FUNCTION-008: Nested Folder Navigation and Contents](./FUNCTION-008-nested-folder-navigation-and-contents.md)
