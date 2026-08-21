# FUNCTION-007: Settings and Shared Access Management

- **Status:** Accepted
- **Date:** 2026-08-20

## Purpose

The authenticated `/settings` page has two focused responsibilities: let an email/password user change their password, and let an owner review, selectively revoke, or recursively make private the Data Rooms, files, and folders they have shared. It does not duplicate the share-creation dialog or display content shared *with* the current user.

## Components

### Password section

- **Change password** contains current password, new password, and confirm-new-password inputs, each with labels and inline validation.
- New password follows the configured Supabase policy and must differ from the current password; confirmation must match before submission.
- The section has a single **Save new password** action. Password input values are never stored in application state, URL parameters, logs, or the database.
- For a Google-only account with no email/password credential, the section explains that Google manages sign-in. Password enrollment is outside this MVP rather than presenting a misleading change-password form.

### Shared by me section

- **Shared by me** lists active public links and active private-recipient shares created by the current owner. It never lists incoming shares from other owners.
- Rows are grouped by the shared Data Room, PDF, or folder and show its type icon, name, share mode (**Public link** or **People**), recipient count/name where applicable, and an **Open item** action for review.
- A public-link row has **Revoke public link**. A private-recipient row has **Remove access** for that specific recipient. A grouped resource also offers **Make private** when it or anything below it has active access to remove.
- **Make private** is recursive. For a selected file it covers that file; for a selected folder it covers the folder and every nested file/folder; for a selected Data Room it covers the complete room.

## Behavior

### Change password

1. The user enters current password, a policy-compliant different new password, and a matching confirmation.
2. The client calls Supabase Auth’s authenticated password update with both `current_password` and the new password. It never sends a password to NestJS.
3. While saving, controls are disabled and the password values remain only in the active form.
4. On success, the frontend clears the form, shows a confirmation, and asks Supabase to sign out other sessions. The current session continues so the user can remain in Settings.
5. An incorrect current password, weak/reused new password, expired session, or reauthentication requirement shows a specific safe message. An expired session redirects to login; a reauthentication requirement tells the user how to complete the configured Supabase verification before retrying.

### Review and revoke shared access

1. On opening Settings, the client requests only the current owner’s active outgoing share grants, grouped by resource. It uses ordinary pagination if the owner has many shared items.
2. **Open item** navigates to the normal folder/PDF review page; it does not create a new share or expose a raw public token.
3. **Revoke public link** asks for confirmation, then marks only that link grant revoked. The resource becomes inaccessible through that public URL unless another active public link exists for the same scope.
4. **Remove access** asks for confirmation, then revokes only that selected person’s grant. Other people sharing the same item remain unaffected.
5. **Make private** first loads a server-derived impact summary. For a folder or Data Room, the confirmation shows descendant folder/file counts and the number of active grants that will be revoked.
6. On confirmation, NestJS recursively revokes every active public/private grant scoped to the selected resource or any descendant. For a file/folder it also creates a privacy boundary at the selected node, so a grant on an ancestor cannot continue to authorize that subtree. For a whole Data Room it revokes every room-level and node-level grant.
7. A direct share created later on a privacy-boundary folder can share that folder and its descendants again without exposing its parents; making it private again repeats the recursive revocation.
8. After a confirmed revoke, the client refreshes the list from the server. Future metadata and signed-PDF URL requests are denied immediately; an already-issued short-lived Storage URL remains valid only until its expiry.

## States and edge cases

| Situation | Expected behavior |
| --- | --- |
| Google-only account | Explain that Google manages login; hide the unsupported password-change form. |
| Current password incorrect | Keep form open, clear password inputs, and show a neutral validation error. |
| New password invalid, reused, or mismatch | Block/save error with the applicable inline guidance. |
| Session expired | Do not change password; redirect to login with a safe session-expired message. |
| No outgoing shares | Show a compact **No active shares** state. |
| One recipient is removed | Remove only that row after server confirmation; retain remaining recipients/links. |
| Selected file made private | Revoke its direct grants and block any share inherited from an ancestor. |
| Selected folder made private | Revoke grants on the folder and every descendant, block ancestor-share inheritance at that folder, and remove affected entries from **Shared by me**. |
| Selected Data Room made private | Revoke every Data Room and descendant grant, making the complete room private. |
| Shared item was deleted | Omit it on refresh; a stale revoke/open request reports it as unavailable. |
| Ownership/share changed in another session | Server denies stale mutations and refreshes the displayed state. |
| Network/server error | Keep current form/list state and do not report success until confirmed. |

## User flow

```mermaid
flowchart TD
    A[Open Settings] --> B{Choose section}
    B --> C[Change password]
    C --> D[Validate current/new/confirmation]
    D --> E[Supabase authenticated password update]
    E --> F[Clear form and sign out other sessions]
    B --> G[Shared by me]
    G --> H[Load active outgoing grants]
    H --> I{Manage grant}
    I --> J[Revoke public link]
    I --> K[Remove one recipient]
    I --> L[Make selected resource private recursively]
    J --> M[Refresh shared list]
    K --> M
    L --> M
```

## Acceptance criteria

- `/settings` contains only a password-management section and an outgoing shared-access section.
- Password change requires current, new, and confirmed password; it uses Supabase Auth directly and never sends a password to NestJS or application PostgreSQL.
- Successful password updates clear form values and sign out other sessions; safe validation/session errors are handled without false success.
- **Shared by me** lists only active shares created by the current owner and lets them review the target item.
- The owner can revoke a public link, one private recipient, or make a selected Data Room/file/folder private; each action requires confirmation and server-side ownership validation.
- Making a file or folder private recursively revokes grants on the selected subtree and blocks access inherited from ancestors. Making a Data Room private revokes every grant in it.

## Related decisions

- [ADR-003: Backend Stack and Managed Services Decision](../Technical_decisions/ADR-003-backend-stack.md)
- [ADR-004: Data Room Database Schema and Capacity Limits](../Technical_decisions/ADR-004-data-room-database-schema.md)
- [FUNCTION-001: Authentication and Account Recovery](./FUNCTION-001-authentication-and-account-recovery.md)
- [FUNCTION-005: File and Folder Sharing](./FUNCTION-005-file-and-folder-sharing.md)
- [FUNCTION-006: PDF File Viewer](./FUNCTION-006-pdf-file-viewer.md)
- [FUNCTION-011: Default Data Room and Data Room Sharing](./FUNCTION-011-default-data-room-and-sharing.md)
