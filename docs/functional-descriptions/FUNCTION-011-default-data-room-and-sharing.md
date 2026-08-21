# FUNCTION-011: Default Data Room and Data Room Sharing

- **Status:** Accepted
- **Date:** 2026-08-20

## Purpose

Every authenticated user receives one default owned Data Room that backs **My Files**. The owner can share the whole Data Room through the same public-link or existing-user modes used for a file/folder. The complete room and all content remain private unless an active grant exists.

## Default Data Room lifecycle

- On the first authenticated API bootstrap, NestJS idempotently creates **My Data Room** when the user has no default owned Data Room.
- `/data-rooms` resolves that default and opens its logical root. Concurrent first requests cannot create two defaults.
- The MVP has no create, switch, rename, or delete Data Room UI. The database may support multiple rooms later, but current product behavior always has one default owned room per user.
- Files/folders shared by other owners appear as entry points under **Shared With Me** and do not become part of the recipient's default room.

## Data Room sharing

### Entry point and modes

- The default Data Room header has an owner-only **Share Data Room** action.
- The dialog reuses FUNCTION-005's **Public link** and **People with access** tabs and clearly states that access covers every current and future descendant.
- Public access is view-only for anyone with the unguessable link. Private access is view-only for one or more selected existing accounts after sign-in.
- Recipients receive no create, upload, rename, move, delete, or share controls.

### Behavior

1. NestJS verifies ownership and creates a Data Room-scoped `LINK` or one/many `USER` grants with no `scope_node_id`.
2. A valid Data Room grant permits read-only navigation from the logical root through all descendants, except a file/folder explicitly marked as a privacy boundary after the grant was created.
3. New content created outside a privacy boundary inherits the active Data Room share automatically; permissions are not copied to every node.
4. A private recipient sees one Data Room entry under **Shared With Me** and signs in before access. A public visitor enters a scoped public shell with no authenticated global search or owner controls.
5. Revoking one public link or recipient removes only that grant. **Make private** for the Data Room revokes every room-level and node-level grant in the Data Room in one owner-authorized transaction.
6. Future metadata and signed-view requests immediately use the new access state. Already-issued Storage signed URLs expire after their short configured lifetime.

## States and edge cases

| Situation | Expected behavior |
| --- | --- |
| First authenticated visit | Create exactly one default room and open its root. |
| Concurrent bootstrap requests | Return the same default room; database uniqueness prevents duplicates. |
| No incoming shares | Omit **Shared With Me** completely. |
| Data Room public link revoked | Show a generic unavailable page; reveal no room metadata. |
| Private recipient removed | Remove the entry on refresh and deny stale navigation. |
| Descendant made private | Hide that node and its complete subtree from grants inherited from the Data Room. |
| Descendant shared directly later | Permit that direct scope without reopening its parents or siblings. |
| Whole Data Room made private | Revoke every room/file/folder grant and remove all affected outgoing share rows from active Settings results. |
| Viewer invokes mutation API | Deny server-side and leave data unchanged. |

## Acceptance criteria

- Every authenticated user has exactly one default owned Data Room for the MVP, created idempotently on first bootstrap.
- The owner can share the whole room publicly or with multiple existing users through view-only grants.
- Data Room access includes descendants by inheritance but cannot cross a descendant privacy boundary.
- New descendants inherit an active Data Room grant unless they are inside a privacy boundary.
- A Data Room recipient is read-only and sees one entry under **Shared With Me**; a public visitor sees only the shared public shell.
- Individual grants can be revoked, and making the Data Room private recursively revokes every grant in the room.

## Related decisions

- [ADR-003: Backend Stack and Managed Services Decision](../Technical_decisions/ADR-003-backend-stack.md)
- [ADR-004: Data Room Database Schema and Capacity Limits](../Technical_decisions/ADR-004-data-room-database-schema.md)
- [FUNCTION-003: Data Room Root Home and Creation Actions](./FUNCTION-003-data-room-root-home-and-creation-actions.md)
- [FUNCTION-005: File and Folder Sharing](./FUNCTION-005-file-and-folder-sharing.md)
- [FUNCTION-007: Settings and Shared Access Management](./FUNCTION-007-settings-and-shared-access-management.md)

