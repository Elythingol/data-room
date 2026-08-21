# FUNCTION-005: File and Folder Sharing

- **Status:** Accepted
- **Date:** 2026-08-20

## Purpose

An owner can share one PDF file or one folder from that item’s context menu. The sharing dialog supports two clearly distinct modes:

- **Public link** — anyone who possesses the unguessable link can view the selected file or the selected folder and its descendants.
- **Private share** — the owner selects one or more people who already have Data Room accounts. The resource link works only after a selected recipient signs in; the link itself grants no access.

All files and folders are private by default. The initial recipient role is view-only. Recipient editing, download policy, notifications, groups, and expiration controls are outside this scope. File moving is owner-only and defined separately in FUNCTION-010.

## Components

### Share entry point and dialog

- An owner opens the three-dot item menu or right-clicks a folder/PDF and selects **Share**.
- The modal identifies the exact item by type icon and name. It has two labeled tabs: **Public link** and **People with access**.
- The owner is the only user who can create, view, or revoke shares for an item in this MVP. A viewer never receives the Share action.
- All actions are server-authorized; a stale dialog cannot create or revoke access after ownership changes.

### Public link tab

- When no active public link exists, the tab presents a **Create public link** action and states that anyone with the link can view the selected scope.
- When a link exists, the tab shows a read-only link field, **Copy link**, and **Revoke public link**. The raw link is shown only to the owner at creation/management time.
- Creating a link creates or reuses one active viewer link for the selected item. Repeated clicks do not create an uncontrolled collection of links.
- A folder public link opens at the shared folder and permits navigation only through that folder’s descendants. It does not expose its parent, siblings, Data Room root, or other shares.
- A PDF public link opens the shared PDF only. It does not expose its containing folder or other files.

### People with access tab

- The owner enters one or more existing users’ verified email addresses. Enter or comma adds an address as a recipient chip.
- Before the owner saves, the API resolves every recipient against registered application accounts. An unknown, malformed, duplicate, or owner email is marked inline and cannot be included in the share request.
- The owner may remove any recipient chip before saving. Saving creates one view-only permissioned share for each valid selected account in one transaction.
- After saving, the tab lists each recipient’s display name/email and a per-person **Remove access** action. It also provides **Copy private link**.
- The private link is the normal application URL for the item. A selected recipient who opens it while signed out is asked to sign in; an unselected account receives an access-denied response. The URL is not a credential and may safely be copied only as a navigation aid.

## Behavior

### Create and use a public link

1. The owner selects **Share**, opens **Public link**, and chooses **Create public link**.
2. NestJS confirms ownership of the exact file/folder scope, creates a cryptographically random public-link token when needed, stores only its hash, and returns the raw URL over the authenticated response.
3. The owner can copy the URL. The client uses an accessible copied confirmation rather than assuming clipboard access succeeded.
4. A visitor opening the public URL does not need an account. The backend validates the token, active status, and selected scope before it returns metadata or a short-lived PDF view URL.
5. The visitor may browse a shared folder’s descendants or view a shared PDF, but can never navigate above the shared scope.

### Share with existing users

1. The owner selects **People with access** and adds one or more recipient email addresses.
2. The client validates email syntax and asks the API to resolve the submitted recipient set. The API accepts only existing application users, excludes the owner, and deduplicates canonical email addresses.
3. The owner selects **Share with people**. NestJS rechecks ownership and atomically creates a `USER` share grant for every valid recipient.
4. The dialog displays the current recipient list and offers the normal private resource URL for copying.
5. A recipient opens the URL, signs in if required, and is authorized only if their current account has an active grant for the file/folder or its ancestor scope.
6. A recipient of a folder can browse its descendants. A recipient of a file can view only that file. Neither recipient can navigate upward into the owner’s unshared content.

### Revoke access

1. The owner reopens **Share** for the exact item.
2. On **Public link**, **Revoke public link** requires confirmation and immediately marks the link grant revoked.
3. On **People with access**, **Remove access** requires confirmation for that recipient and revokes only that recipient’s grant. Other recipients stay unaffected.
4. Future public-link requests and future signed PDF URLs are denied immediately. A Storage signed URL already issued remains valid only until its short expiry, as defined by ADR-003.
5. The dialog refreshes from the server after each completed revocation.

The same active grants can be reviewed and revoked centrally from Settings as defined in [FUNCTION-007](./FUNCTION-007-settings-and-shared-access-management.md); the item dialog remains the quickest way to manage one selected item.

Revoking one public link or one recipient affects only that grant. The stronger **Make private** action in Settings recursively revokes grants on the selected item and every descendant and blocks access inherited from shared ancestors. Data Room-level sharing uses the same two modes and is defined in [FUNCTION-011](./FUNCTION-011-default-data-room-and-sharing.md).

## States and edge cases

| Situation | Expected behavior |
| --- | --- |
| Viewer or non-owner opens item menu | Share action is absent; any direct request is denied. |
| Public link already exists | Show and reuse the active link; do not create a duplicate on repeated clicks. |
| Public link is revoked | It displays as unavailable; future visitors receive a generic no-longer-available page. |
| Unknown or unregistered email | Mark the recipient as unavailable; do not create a partial share. |
| Owner adds themself | Reject the recipient because ownership already provides access. |
| Same recipient added more than once | Collapse to one recipient chip and one share grant. |
| Multiple recipients, one invalid | Keep valid chips selectable but require removal/fixing of invalid chips before save; no partial write occurs. |
| Recipient’s access is revoked while their page is open | The next metadata or signed-URL request is denied; show access no longer available and leave the shared scope. |
| Folder containing nested folders/PDFs | Share grants view-only access through all descendants, not parents or siblings. |
| Selected item is deleted | Its shares and public URL become unavailable because the target no longer exists. |
| Clipboard access is denied | Keep link visible and let the owner select/copy it manually. |
| Network/server error | Keep unsaved recipients and link-management state; do not claim access was granted or revoked until confirmed by the server. |

## User flow

```mermaid
flowchart TD
    A[Owner selects Share on a folder or PDF] --> B{Share mode}
    B --> C[Public link]
    C --> D[Create or show active link]
    D --> E[Copy link]
    E --> F[Anyone opens scoped viewer]
    B --> G[People with access]
    G --> H[Add existing account emails]
    H --> I[Validate and deduplicate recipients]
    I --> J[Create viewer grants]
    J --> K[Copy normal private resource URL]
    K --> L[Recipient signs in]
    L --> M[View only if active grant matches scope]
    D --> N[Owner revokes public link]
    J --> O[Owner removes one recipient]
```

## Acceptance criteria

- The owner can open **Share** for any folder or ready PDF through its context/action menu.
- The dialog offers a public link and a multi-recipient private share, both clearly identified as view-only.
- A public link grants unauthenticated access only to the selected PDF or selected folder subtree, never to its parent or siblings.
- Private recipients must be existing registered accounts, may be added in one transaction, and must sign in before the normal resource URL grants access.
- Unknown, duplicate, malformed, and owner recipient entries cannot create a share.
- The owner can copy, revoke, and re-open an active public link; the owner can list and remove individual private recipients.
- Revocation blocks future authorization and signed-URL issuance, while already-issued short-lived Storage URLs follow their documented expiry.
- All create and revoke operations are checked server-side for current ownership and scope; error states never report a false success.

## Related decisions

- [ADR-003: Backend Stack and Managed Services Decision](../Technical_decisions/ADR-003-backend-stack.md)
- [ADR-004: Data Room Database Schema and Capacity Limits](../Technical_decisions/ADR-004-data-room-database-schema.md)
- [FUNCTION-004: File and Folder Item Actions](./FUNCTION-004-file-and-folder-item-actions.md)
- [FUNCTION-007: Settings and Shared Access Management](./FUNCTION-007-settings-and-shared-access-management.md)
- [FUNCTION-011: Default Data Room and Data Room Sharing](./FUNCTION-011-default-data-room-and-sharing.md)
