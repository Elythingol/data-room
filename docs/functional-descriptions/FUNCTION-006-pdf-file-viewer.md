# FUNCTION-006: PDF File Viewer

- **Status:** Accepted
- **Date:** 2026-08-20

## Purpose

An authorized user can review a ready PDF directly in the browser without downloading it into application JavaScript or leaving the Data Room. The MVP uses the browser’s native PDF viewer for simple, on-the-fly review; it does not build custom page, zoom, annotation, or editing controls.

## Components

### Viewer page

- Selecting a ready PDF from **My Files**, **Shared With Me**, search, or an allowed folder opens the file-view route.
- The top breadcrumb from [FUNCTION-004](./FUNCTION-004-file-and-folder-item-actions.md) appears above the viewer. It follows only authorized ancestors and starts at the shared scope for a public or private recipient.
- The header displays the PDF icon, current file name, and **Open in new tab**. It is read-only; mutation controls remain governed by item permissions.
- The main area is a responsive native browser PDF frame (`<iframe>`) with an accessible title containing the file name. The frame is mounted only after the application receives an authorized view URL.

### Native controls and fallback

- Browser-native controls provide page navigation, zoom, text selection, search, print, and any browser-provided download action. The application does not duplicate them.
- **Open in new tab** obtains a fresh authorized view URL and lets the browser render the document in a top-level tab.
- If inline viewing is unavailable or fails, the page shows an explanation and the open-in-new-tab action instead of a broken frame.

## Behavior

1. The client requests current file metadata and an access-checked, short-lived PDF view URL from NestJS.
2. NestJS verifies owner, active permissioned-share, or active public-link access before issuing a URL. Only a `READY` file with `application/pdf` is eligible.
3. While pending, the page shows a document loading state and never exposes an opaque Storage key or permanent document URL.
4. After success, the client renders the frame with the signed URL, `referrerPolicy="no-referrer"`, and a descriptive title.
5. If the URL expires before load, the viewer shows **Reload preview**. Reload obtains a fresh URL only after another authorization check.
6. **Open in new tab** follows the same authorization rule and never exposes a stored signed URL indefinitely.

## States and edge cases

| Situation | Expected behavior |
| --- | --- |
| View URL loading | Show loading; do not mount an empty frame. |
| Browser cannot preview PDF inline | Show fallback and **Open in new tab**. |
| URL expires or frame load fails | Keep safe file metadata visible; offer reload/new tab. |
| File is missing, not ready, or not PDF | Show generic no-longer-available state; do not render a viewer. |
| Access revoked before URL issue | Deny request and return to nearest permitted context. |
| Access revoked after frame load | Future reload/new-tab requests are denied; the already-loaded document remains only for its signed-URL/browser lifetime. |
| Public file link | Show only the scoped PDF; no global search, mutation controls, or unshared parent breadcrumb. |
| Network/API failure | Offer retry without exposing Storage details. |

## User flow

```mermaid
flowchart TD
    A[Select ready PDF] --> B[Request metadata and authorized view URL]
    B --> C{Authorized READY PDF?}
    C -- No --> D[Show access or unavailable state]
    C -- Yes --> E[Load native browser PDF frame]
    E --> F{Inline view available?}
    F -- Yes --> G[Review with browser controls]
    F -- No --> H[Open in new tab]
    G --> I{Expired or reload?}
    I -- Yes --> B
    I -- No --> G
```

## Acceptance criteria

- An authorized ready PDF opens in the application through the native browser PDF renderer.
- A frame is mounted only with a current short-lived, access-checked URL; no permanent Storage URL or object key is exposed.
- The viewer has an authorized breadcrumb, file name, accessible frame title, loading/error states, and an open-in-new-tab fallback.
- No PDF.js, `react-pdf`, custom page renderer, or custom zoom/annotation system is included.
- File/folder-share recipients and public-link visitors remain confined to their allowed scope.

## Related decisions

- [ADR-002: Frontend Stack Decision](../Technical_decisions/ADR-002-frontend-stack.md)
- [ADR-003: Backend Stack and Managed Services Decision](../Technical_decisions/ADR-003-backend-stack.md)
- [FUNCTION-004: File and Folder Item Actions](./FUNCTION-004-file-and-folder-item-actions.md)
- [FUNCTION-005: File and Folder Sharing](./FUNCTION-005-file-and-folder-sharing.md)
