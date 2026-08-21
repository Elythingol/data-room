# FUNCTION-010: File Move

- **Status:** Accepted
- **Date:** 2026-08-20

## Purpose

An owner can move a ready PDF to another folder or to the Data Room root without copying its bytes. Folder moves are outside the MVP; this keeps subtree counters and hierarchy mutation risk small while satisfying the required file-move flow.

## Components

### Move entry and destination picker

- **Move** appears in a ready PDF's three-dot and right-click menus for the owner only.
- The dialog identifies the PDF and presents the same Data Room root plus its folder tree as possible destinations.
- Folders load on expansion rather than loading the whole tree. The current parent is selected and disabled as a no-op destination.
- The dialog has **Move here** and **Cancel**. The primary action is disabled until another authorized destination is selected.

## Behavior

1. The owner opens **Move**, expands folders as needed, and selects a destination in the same Data Room.
2. NestJS rechecks ownership of the file and destination, confirms the file is `READY`, and rejects cross-Data-Room moves.
3. In one transaction, it locks source/destination counter rows, checks the destination's 250-file limit and canonical sibling-name conflict, updates `nodes.parent_node_id`, and adjusts source/destination ancestor counters.
4. The `file_objects.object_key` and Storage bytes do not change. Direct grants on the file stay attached to its node.
5. Inherited access is recalculated from the new parent chain. A recipient who had access only through the old parent loses it; a recipient of the new parent gains read access unless the file itself blocks inherited shares.
6. On success, the source listing removes the PDF and the destination contains it. Search and breadcrumbs use the new metadata path.

## States and edge cases

| Situation | Expected behavior |
| --- | --- |
| Current folder selected | Disable **Move here** because no state would change. |
| Destination has same canonical file/folder name | Keep dialog open and require rename or another destination. |
| Destination has 250 active files | Reject move and show the configured limit. |
| Destination deleted or changed while dialog is open | Recheck on submit, reject stale selection, and refresh the tree. |
| Cross-Data-Room destination | Do not offer it; reject a forged request. |
| File is pending/failed/deleted | Move is unavailable and a stale request returns no-longer-available. |
| Viewer attempts move | UI action is absent and API denies the mutation. |
| File has direct shares | Preserve them because the node identity is unchanged. |
| Access existed through old parent | Revoke effective inherited access after move unless another active grant applies. |
| Transaction fails | Keep the file in its original parent and do not adjust Storage or counters partially. |

## Acceptance criteria

- Owners can move a ready PDF within its current Data Room to the root or another folder; viewers cannot.
- Folder move and cross-Data-Room move are not offered in the MVP.
- Destination quota and sibling-name conflicts are checked atomically before the parent changes.
- Moving updates only PostgreSQL hierarchy/counters; the private Storage object is neither copied nor renamed.
- Direct file grants stay with the file, while inherited access follows the new parent hierarchy and privacy boundaries.
- Failed or stale moves leave source metadata, destination metadata, counters, and Storage unchanged.

## Related decisions

- [ADR-003: Backend Stack and Managed Services Decision](../Technical_decisions/ADR-003-backend-stack.md)
- [ADR-004: Data Room Database Schema and Capacity Limits](../Technical_decisions/ADR-004-data-room-database-schema.md)
- [FUNCTION-004: File and Folder Item Actions](./FUNCTION-004-file-and-folder-item-actions.md)

