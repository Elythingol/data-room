# ADR-004: Data Room Database Schema and Capacity Limits

- **Status:** Accepted
- **Date:** 2026-08-20

## Context

The Data Room needs a relational metadata model for owned Data Rooms, real folders, files, sharing, and temporary upload access. Supabase Storage stores only document bytes; it does not provide the application's folder hierarchy, names, sharing inheritance, or aggregate statistics.

The take-home explicitly asks how folder subtree size and item count scale, and how a Data Room with 100,000 files should be listed and indexed. The schema must make the normal user experience fast without adding the operational complexity of a full Google Drive or Dropbox implementation.

The MVP is PDF-only and must have bounded upload and hierarchy limits that are easy to explain, enforce, and operate.

## Decision

### Design principles

- PostgreSQL is the source of truth for Data Room metadata and access rules; Supabase Storage is the private blob store.
- A folder and a file are both addressable hierarchy items, so they share a base `nodes` table.
- A node has exactly one parent. The hierarchy is a tree, not a graph; shortcuts and multiple parents are out of scope.
- Storage keys are opaque IDs and never encode user-visible folder paths or names.
- Folder statistics are cached and updated transactionally. Ordinary page loads never recursively count an entire subtree.
- Sharing is scoped to a Data Room or a node and applies to that node's descendants.
- Every resource is private by default. A node can block shares inherited from ancestors when an owner explicitly makes that subtree private.
- Quotas are checked before a mutation and are backed by counter rows, not `COUNT(*)` queries.

### Managed-service responsibility boundary

Supabase is intentionally limited to two managed capabilities:

- **Supabase Auth** owns credentials, provider identities, sessions, JWTs, email confirmation, Google OAuth, and recovery-token validity.
- **Supabase Storage** owns the bytes in the private PDF bucket and executes short-lived signed upload/view operations.

Railway PostgreSQL owns everything else: application profiles, verified-email lookup metadata, Data Rooms, the node hierarchy, display names, file/object metadata, upload sessions, quotas and cached counters, share grants, privacy barriers, search metadata/indexes, and password-recovery audit records. NestJS is the only domain-database client and the only layer that applies business authorization. PDF bytes, passwords, provider sessions, and raw recovery tokens never enter the domain database.

### Entity relationship model

```mermaid
erDiagram
    app_users ||--o{ data_rooms : owns
    app_users ||--o{ auth_recovery_requests : requests
    data_rooms ||--o{ nodes : contains
    nodes ||--o{ nodes : parents
    nodes ||--o| file_objects : extends_file
    nodes ||--o| folder_stats : has_when_folder
    data_rooms ||--|| data_room_stats : summarizes
    app_users ||--|| owner_usage : consumes_quota
    data_rooms ||--o{ share_grants : scopes
    nodes o|--o{ share_grants : scopes
    nodes ||--o{ upload_sessions : reserves_upload
    app_users ||--o{ share_grants : receives_or_creates
```

### Tables

| Table | Purpose | Important columns and constraints |
| --- | --- | --- |
| `app_users` | Local profile for a Supabase Auth identity. | `id UUID PK` equals the verified Supabase `sub`; `display_name`; verified `email`; canonical `email_key UNIQUE`; timestamps. Auth credentials and password data never enter this table. The profile email is synchronized only from verified Supabase claims and lets an owner select existing users for permissioned sharing. |
| `auth_recovery_requests` | Application audit record for a requested password-recovery link. | `id UUID PK`; nullable `user_id UUID` when Supabase identifies an account (no local-profile FK required); `email_hash`; unique `provider_token_hash`; `status` (`REQUESTED`, `SUPERSEDED`, `COMPLETED`, `DELIVERY_FAILED`); `requested_at`; `superseded_at`; `completed_at`. It stores neither a raw token/action link nor a password. |
| `data_rooms` | A top-level owned Data Room. | `id UUID PK`; `owner_user_id FK`; `name`; `is_default BOOLEAN`; timestamps. Its root is logical—there is no hidden root-folder node. One partial unique index permits at most one default room per owner. |
| `nodes` | The file-system catalog. | `id UUID PK`; `data_room_id`; nullable `parent_node_id`; `kind` enum (`FOLDER`, `FILE`); `name`; `name_key`; `blocks_inherited_shares BOOLEAN NOT NULL DEFAULT false`; `created_by`; timestamps. `parent_node_id IS NULL` means the Data Room root. |
| `file_objects` | File-only metadata and Storage identity. | `node_id UUID PK/FK`; `bucket`; unique `object_key`; `media_type`; `size_bytes BIGINT`; optional checksum; `status` enum (`PENDING`, `UPLOADING`, `READY`, `FAILED`). Only `READY` files are viewable. |
| `upload_sessions` | Short-lived upload reservation. | `id UUID PK`; `file_node_id FK`; `created_by`; expected size/type; `expires_at`; `completed_at`; status. It links signed upload issuance to the eventual completion request. |
| `share_grants` | Permissioned shares and public links. | `id UUID PK`; `data_room_id`; nullable `scope_node_id`; `subject_type` enum (`USER`, `LINK`); nullable `recipient_user_id`; nullable `token_hash`; `role` enum (`VIEWER`, `EDITOR`); `expires_at`; `revoked_at`; `created_by`. |
| `folder_stats` | Constant-time folder quota and subtree statistics. | `folder_node_id UUID PK/FK`; direct file/folder counts; descendant file/folder counts; descendant byte total; `revision`; `updated_at`. Exists only for `FOLDER` nodes. |
| `data_room_stats` | Root-level equivalent of `folder_stats`. | `data_room_id UUID PK/FK`; direct and descendant counts; descendant byte total; `revision`; `updated_at`. |
| `owner_usage` | Owner-level active-folder quota. | `owner_user_id UUID PK/FK`; `active_folder_count`; `revision`; `updated_at`. Shared folders do not consume the recipient's quota. |

`app_users` has no database foreign key into Supabase's managed Auth schema. The NestJS authentication guard verifies the token, then upserts the local profile by its immutable Supabase user ID.

`app_users.email` and `email_key` are application metadata, not credentials. On a verified authenticated request, NestJS may synchronize them from the Supabase claim; it never accepts another user's email address from a browser as proof of identity. Permissioned-share recipient lookup uses the canonical `email_key` and returns only eligible existing accounts.

### Password-recovery audit trail

`auth_recovery_requests` fulfils the product requirement to track password-reset magic links while leaving Supabase Auth responsible for credentials and recovery-token security.

- The backend normalizes the submitted email and stores only an HMAC-SHA-256 digest (`email_hash`) for correlation and rate-limit/audit purposes. It never stores a plaintext email in this table.
- When Supabase's server-only `auth.admin.generateLink({ type: 'recovery' })` succeeds, the backend stores the returned `hashed_token` as `provider_token_hash`, the linked `user_id`, and a `REQUESTED` status before Resend receives the action link. The server configures the callback with the opaque record ID; it is not a credential.
- A new request marks earlier still-`REQUESTED` records for the same user as `SUPERSEDED`; its application record is no longer considered current. Supabase remains the authority on whether an older provider link is technically valid.
- After Supabase exchanges a valid link for a recovery session and the user successfully changes the password, the frontend reports completion through an authenticated NestJS endpoint. The backend accepts the callback record ID only when it belongs to the recovered Supabase user, then marks it `COMPLETED` with `completed_at`.
- Failed generation or delivery never exposes account existence to the browser. The public request endpoint returns the same success message for every syntactically valid email address and has a strict IP/email rate limit.
- Recovery records are append-only audit metadata for the MVP. A scheduled cleanup may remove or anonymize expired records later; it is not required for the take-home.

Required indexes are `UNIQUE (provider_token_hash)`, `(user_id, requested_at DESC)`, and `(email_hash, requested_at DESC)`. The recovery module alone may read these rows; no endpoint returns a stored token hash.

### Core node integrity

The `nodes` table uses an adjacency list: every item knows only its direct parent. This mirrors the useful part of Google Drive's model—folders are metadata-only items and an item has one parent—without adding Google Drive's shortcuts, shared-drive variants, or multiple permission types.

The following database guarantees are mandatory:

- `nodes` has a composite unique key on `(id, data_room_id)`.
- `(parent_node_id, data_room_id)` is a composite foreign key to `(id, data_room_id)`, so a node cannot be placed under an item from another Data Room.
- A migration-owned PostgreSQL trigger rejects a parent that is not a folder.
- The same trigger rejects a move that makes a folder its own ancestor and rejects nesting deeper than 10 folder levels.
- `name_key` is a canonical collision key produced by one backend helper. The display `name` is preserved; conflicts use `name_key`.
- A unique expression index on `(data_room_id, COALESCE(parent_node_id, zero_uuid), name_key)` prevents two active siblings, including root children, from having the same canonical name.
- A `file_objects` row is permitted only for a `FILE` node, and `folder_stats` only for a `FOLDER` node; migration-owned triggers enforce these cross-table type rules.

The initial product hard-deletes metadata. There is no recycle bin, soft deletion, shortcut, or file-versioning table in the MVP. Those features can be added later without changing the node/share model.

On the first authenticated application bootstrap, NestJS idempotently creates one owned default Data Room named **My Data Room** if none exists. The MVP has no create/switch/delete Data Room UI, although the schema supports adding it later. The partial unique default-room index and a transaction prevent duplicate defaults during concurrent first requests.

### File upload and storage limits

The private `data-room-files` bucket accepts only PDFs:

| Limit | Value | Enforcement |
| --- | ---: | --- |
| Allowed media type | `application/pdf` only | Supabase bucket `allowedMimeTypes`; NestJS validates the declared MIME type; frontend filters file selection. |
| Maximum file size | **25 MiB** (`26,214,400` bytes) | Supabase global limit must be at least 25 MiB; the `data-room-files` bucket limit is exactly 25 MiB; NestJS validates the declared size before issuing a signed URL. |
| Account storage quota | **150 MiB** (`157,286,400` bytes) per account, across every Data Room it owns | NestJS sums the maintained per-room `descendant_size_bytes` plus live upload reservations, under an `owner_usage` row lock, before issuing a signed URL. |
| Upload state | One active `upload_session` per file node | NestJS refuses completion after expiry, type/size mismatch, or missing Storage object. |
| Visibility | `READY` only | Pending, uploading, and failed files are never returned by folder listing or signed-view endpoints. |

The account quota is deliberately derived rather than counted. A stored `owner_usage.bytes` column
would have to be decremented on completion, cancellation, expiry, deletion, and every failure path,
and any missed path leaks quota permanently. Summing the per-room counters that are already
maintained, plus only those `upload_sessions` that are still `PENDING` and unexpired, makes
abandoned reservations release themselves when their TTL passes — no sweeper job, no drift.

25 MiB is an intentional MVP cap: it covers normal contracts and reports while avoiding a requirement for resumable uploads, a NestJS streaming proxy, or background document processing. If a later product requirement needs larger documents, use Supabase's resumable upload support and revisit this decision; do not silently raise the bucket limit.

The raw file name and folder path are not sent to Storage as the object key. NestJS creates an opaque UUID-based key such as `objects/<file-node-id>/<upload-session-id>.pdf`. Rename and move operations therefore modify only PostgreSQL metadata and never copy document bytes.

### Hierarchy and active-content limits

The limits below are product limits, not database capacity limits. They preserve a simple user experience while leaving enough room for the required 100,000-file scaling discussion.

| Limit | Value | Meaning |
| --- | ---: | --- |
| Maximum folder depth | **10** | A Data Room root is depth 0; a folder may be nested at most ten folder levels below it. |
| Direct active files per folder | **250** | Counts `PENDING`, `UPLOADING`, and `READY` file nodes directly within one folder or the Data Room root. This prevents quota bypass through abandoned signed uploads. |
| Direct active folders per folder | **25** | Counts immediate child folders within one folder or the Data Room root. |
| Active folders per owner | **1,000** | Counts all non-deleted folders across Data Rooms owned by one user. Shared folders do not count against a recipient. |

These limits still allow a single owner to organize more than 100,000 files: 1,000 folders × 250 direct files provides a theoretical 250,000-file capacity before accounting for files at the root. The system must therefore still use scalable listing and indexing rather than relying on the quotas alone.

### Counter and mutation rules

`folder_stats` and `data_room_stats` contain both direct and descendant values:

- `direct_file_count`
- `direct_folder_count`
- `descendant_file_count`
- `descendant_folder_count`
- `descendant_size_bytes`

Only active nodes count. A `PENDING` or `UPLOADING` file reserves a direct file slot but does not contribute to descendant byte totals until it becomes `READY`.

Every create, upload completion, rename, move, and delete executes through a NestJS domain service inside one PostgreSQL transaction:

1. Lock the affected source and destination statistic rows in a deterministic order.
2. Validate the direct-child quota and owner quota from the locked counter rows.
3. Perform the metadata mutation.
4. Apply the correct count and size delta to every affected ancestor with a recursive CTE.
5. Increment the affected statistic-row revisions and commit.

For a folder move or delete, the service uses the folder's cached descendant totals. It adjusts ancestors in `O(depth)` rather than inspecting every descendant. The 10-level depth cap bounds this work.

Database triggers protect tree integrity; application services own aggregate-counter updates because move and delete semantics are easier to review and test as explicit domain operations. A maintenance command will recompute one folder or an entire Data Room's statistics to repair a rare operational inconsistency.

### Sharing and authorization queries

`share_grants` handles both supported sharing modes without a polymorphic target table:

- `scope_node_id IS NULL` grants access to the full Data Room.
- A non-null `scope_node_id` grants access to a folder or a single file.
- `subject_type = USER` requires `recipient_user_id` and has no token.
- `subject_type = LINK` requires a cryptographically random raw token's SHA-256 hash and has no recipient user.
- All current shares are `VIEWER`. `EDITOR` is reserved for a future migration/API version and is not accepted by MVP endpoints.
- `revoked_at` immediately blocks future authorization checks and signed-URL issuance.

Each selected permissioned recipient has one `USER` grant row. A partial unique expression index on `(recipient_user_id, data_room_id, COALESCE(scope_node_id, zero_uuid)) WHERE subject_type = 'USER' AND revoked_at IS NULL` prevents duplicate active shares for the same recipient and scope while allowing a later re-share after revocation. A permissioned resource URL is only a navigation pointer: the recipient must sign in and still match an active grant. For a public link, the raw token is the access credential and is shown only in the generated URL; PostgreSQL keeps only its SHA-256 hash.

To check a file or folder, the access resolver first checks ownership, then builds the node's ancestor chain with a recursive CTE. It finds the nearest ancestor, including the target, with `blocks_inherited_shares = true`. When a barrier exists, grants scoped above that node and Data Room-wide grants are ignored; only a matching active grant on the barrier or between the barrier and target may authorize access. With no barrier, an active Data Room or ancestor grant may authorize the target. A direct grant on a privacy-boundary folder therefore re-shares that folder and is inherited by its descendants without reopening its parents.

Making content private is one owner-only transaction:

1. Lock the selected node and relevant share rows.
2. Enumerate the selected node and all descendants with a recursive CTE.
3. Set `revoked_at` on every active grant scoped to any node in that subtree.
4. Set `blocks_inherited_shares = true` on the selected node so grants from its ancestors cannot flow back into it.
5. Commit, then deny future metadata and signed-URL requests that no longer pass authorization.

For a selected PDF, the subtree contains only that PDF. For a selected folder, every nested folder and file is covered recursively. Making the whole Data Room private revokes every active Data Room-level and node-level grant in that room; no node barrier is needed above its logical root. Renaming, moving, or reparenting a node preserves its barrier value. An already-issued Storage signed URL remains usable only until its short expiry.

This is a miniature form of the inherited folder permissions used by Google Drive, whose child items inherit a parent folder's permissions. It supports adding `EDITOR` later by extending role checks rather than remodeling tables.

### Listing, pagination, and indexes

The folder browser lists direct children only. It never recursively enumerates a Data Room or calculates a subtree total while rendering a folder.

The default ordering is folders first, then files, then `name_key`, then `id`. The API returns an opaque cursor based on `(kind, name_key, id)` and uses keyset pagination. `OFFSET` is not used, because its work increases with the page number.

Required indexes:

| Table | Index or constraint | Query it serves |
| --- | --- | --- |
| `nodes` | `UNIQUE (id, data_room_id)` | Same-Data-Room composite foreign keys. |
| `nodes` | Unique expression index on `data_room_id`, `COALESCE(parent_node_id, zero_uuid)`, `name_key` | Sibling conflict detection. |
| `nodes` | `(data_room_id, parent_node_id, kind, name_key, id)` | Direct-child keyset listing. |
| `nodes` | `(parent_node_id)` | Recursive ancestor and child traversal. |
| `nodes` | `GIN (name_key gin_trgm_ops)` after enabling `pg_trgm` | Global, case-insensitive file/folder name search. |
| `data_rooms` | `(owner_user_id, created_at DESC, id)` and partial `UNIQUE (owner_user_id) WHERE is_default` | Owner's Data Room list and one default room. |
| `file_objects` | `UNIQUE (bucket, object_key)` | Storage completion, view, and cleanup lookup. |
| `upload_sessions` | Partial index on `(status, expires_at)` for incomplete rows | Stale-upload cleanup. |
| `share_grants` | Partial active-user index on `(recipient_user_id, data_room_id, scope_node_id)` | Permissioned-share resolution. |
| `share_grants` | `UNIQUE (token_hash)` | Public-link lookup. |

At 100,000 files, a folder request reads only the requested page—initially 50 nodes—and its parent breadcrumb chain. It remains index-backed regardless of how many siblings came before it. Dropbox follows the same broad principle by returning a cursor and requiring clients to continue listing when more entries exist.

### Global metadata-name search

[FUNCTION-002](../functional-descriptions/FUNCTION-002-global-file-and-folder-search.md) adds global search for folder names and ready PDF file names. It is deliberately a metadata search, not PDF-content search.

- The query accepts a normalized name fragment of at least two characters. NestJS escapes pattern characters and uses a parameterized, case-insensitive `ILIKE` query over `nodes.name_key`.
- The PostgreSQL `pg_trgm` extension and `GIN (name_key gin_trgm_ops)` index support indexed contains matching; a two-character minimum avoids broad one-character searches with too little trigram selectivity.
- The access resolver is part of the query: an owner sees their own Data Room contents, and a recipient sees only items covered by an active share and its descendants without crossing a `blocks_inherited_shares` privacy boundary. The database returns no inaccessible name, path, count, or match signal.
- `FILE` results join `file_objects` and require `status = READY`. Pending, uploading, and failed records are not searchable.
- Results are ordered by match quality (exact name, prefix, then contains match), then `name_key` and `id` for a stable tie-breaker. The API returns at most 50 results and a `truncated` flag; it does not offer pagination or an unbounded result dump.
- Each result includes its node ID, type, display name, Data Room name, and breadcrumb metadata. The browser uses the type to open FUNCTION-008 folder navigation or the FUNCTION-006 PDF viewer; search does not load document bytes.

### Scaling boundaries and future extensions

This schema is deliberately sufficient for an MVP and 100,000-file read scaling. It does not pretend to be a multi-region Google Drive replacement.

If write volume or document count grows materially, introduce these changes only with measured evidence:

- Move statistic updates to an append-only delta ledger plus asynchronous compaction if root-stat counter contention becomes measurable.
- Add a closure table or `ltree` only if recursive ancestry authorization becomes a proven bottleneck. Both make folder moves more expensive.
- Add partitioning by `data_room_id` only after table size and query plans justify it.
- Add an outbox/retry worker for failed Storage deletion if manual cleanup is no longer acceptable.
- Add `file_versions` with a `current_version_id` when optional versioning becomes product scope.
- Add PostgreSQL full-text search or an external search system only when PDF-content search or advanced filtering is implemented; metadata-name search is already covered above.

## Alternatives considered

- **Separate `folders` and `files` tables without a shared node base** — rejected because shares, parents, and hierarchy operations would need polymorphic references or duplicated logic.
- **Storage object paths as the folder hierarchy** — rejected because most object storage is flat or virtual-path based; rename and move would require expensive object operations and would couple display names to blob identity.
- **Recursive `COUNT`/`SUM` on every subtree request** — rejected because it becomes slow and unpredictable for large folders and deep trees.
- **Closure table from day one** — rejected because it adds substantial write amplification for moves and deletes before there is evidence that bounded-depth recursive queries are a bottleneck.
- **Materialized `ltree` path from day one** — rejected because a subtree move rewrites every descendant path; the MVP needs correct, simple move behavior first.
- **Permanent public Storage URLs** — rejected because revocation and document privacy require authorization before issuing short-lived URLs.
- **File versioning, recycle bin, shortcuts, group/domain shares, and audit history** — rejected as valuable but out of scope for the initial take-home MVP.

## Consequences

### Benefits

- Folder/file metadata and sharing have one coherent hierarchy model.
- Rename and move are fast database operations; document bytes stay untouched.
- Folder totals and quotas are constant-time reads backed by bounded-depth mutation work.
- Direct-child listing remains fast for very large Data Rooms.
- The schema supports bounded, indexed global metadata-name search without a document-extraction pipeline.
- It can add `EDITOR`, file versions, PDF-content search, and asynchronous counters without a structural rewrite.

### Trade-offs and risks

- Counter maintenance needs careful transactional implementation and a repair command.
- The owner-level folder quota requires locking an `owner_usage` row during folder creation/deletion.
- Direct browser uploads validate type and size before transfer but do not perform malware inspection.
- A folder share authorization check uses a recursive ancestor query; the depth cap keeps it bounded.
- The 25 MiB cap intentionally excludes large scanned document bundles from the MVP.

### Follow-up work

- Create the Prisma schema and SQL migrations, including the tree-integrity triggers and expression indexes.
- Define REST contracts for folder listing, global metadata-name search, file upload intent/completion, moves, deletes, and shares.
- Keep the accepted folder navigation, upload, move, sharing, and recursive privacy functional descriptions aligned with the schema.
- Configure Supabase global and bucket limits to match this ADR.
- Manually exercise schema migrations and quota-boundary operations during project delivery; automated test tooling is out of scope.

## References

- [Google Drive folders and parents](https://developers.google.com/workspace/drive/api/guides/folder)
- [Google Drive sharing inheritance](https://developers.google.com/workspace/drive/api/guides/manage-sharing)
- [Dropbox cursor-based folder listing](https://developers.dropbox.com/dbx-file-access-guide)
- [Azure hierarchical namespace](https://learn.microsoft.com/en-us/azure/storage/blobs/data-lake-storage-introduction)
- [PostgreSQL recursive queries](https://www.postgresql.org/docs/current/queries-with.html)
- [PostgreSQL multicolumn indexes](https://www.postgresql.org/docs/current/indexes-multicolumn.html)
- [PostgreSQL `pg_trgm` indexes](https://www.postgresql.org/docs/current/pgtrgm.html)
- [Supabase Storage file limits](https://supabase.com/docs/guides/storage/uploads/file-limits)
- [Supabase bucket restrictions](https://supabase.com/docs/guides/storage/buckets/creating-buckets)
