# FUNCTION-009: Multiple PDF Upload

- **Status:** Accepted
- **Date:** 2026-08-20

## Purpose

An owner can upload one or several PDF files directly into the current Data Room root or folder with per-file progress and isolated retryable errors. The browser sends bytes directly to private Supabase Storage; NestJS owns reservation, quotas, validation, metadata, and completion.

## Components

### File selection and queue

- **Upload** opens a picker accepting `.pdf,application/pdf`; dropping files onto the content pane is an equivalent entry point.
- One selection may queue at most **10 files**. Additional files are not queued and receive a clear batch-limit message.
- The upload panel shows every file's name, size, status, progress, error, **Retry**, and **Cancel** where applicable.
- At most **3 files** upload concurrently. Remaining valid files stay queued so the browser and network are not saturated.

### Per-file validation

Before requesting an upload reservation, the client checks:

- the file is declared as `application/pdf` and its name ends in `.pdf`;
- the size is greater than zero and at most **25 MiB** (`26,214,400` bytes);
- the same canonical name is not duplicated within the selected batch.

NestJS independently repeats type, size, name, ownership, direct-folder quota, and sibling-conflict checks. Client validation is only early feedback.

## Behavior

Each file follows `QUEUED → REQUESTING_URL → UPLOADING → FINALIZING → COMPLETE`, or ends in `FAILED`/`CANCELLED`.

1. The client validates the batch and starts up to three valid queue entries.
2. It requests an upload reservation for the target Data Room/folder, original display name, declared type, and size.
3. NestJS authorizes the owner, locks target counters, reserves a direct file slot, creates a `FILE` node plus `PENDING` metadata/upload session, and returns a short-lived signed Storage upload URL and opaque object identity.
4. The browser uploads the bytes directly to the private Supabase bucket and reports byte progress for that file.
5. The client calls the completion endpoint. NestJS locks the session, verifies it is current and incomplete, fetches Storage object metadata, confirms the object exists and matches the expected size/type, then sets the file `READY` and applies byte counters in one transaction.
6. Only after completion does the PDF appear in normal folder listings and search.
7. Other queue entries continue if one file fails. A failed file can be retried without reselecting successful files.

The same canonical sibling namespace applies to files and folders. On conflict the application does not overwrite, version, or silently rename an existing item. The failed row asks the owner to rename the local upload entry or existing item before retrying.

Cancellation before reservation removes the queue entry. Cancellation/failure after reservation marks the upload session failed, releases its reserved file slot, removes the pending node, and asks Storage to delete any partial object. A failed Storage cleanup is logged for the documented manual retry path and never exposes the orphaned object.

## States and edge cases

| Situation | Expected behavior |
| --- | --- |
| More than 10 selected | Queue the first 10 valid candidates and report that the remainder exceeded the batch cap. |
| Non-PDF or empty file | Reject before network access and identify the affected file. |
| File over 25 MiB | Reject before reservation and show the exact maximum. |
| Duplicate name in batch | Keep one candidate and mark duplicates as conflicts; do not overwrite. |
| Existing sibling has same canonical name | Reservation fails for that file only; owner can rename and retry. |
| Folder already has 250 active files | Do not create a reservation; explain the direct-folder limit. |
| Signed URL expires | Mark that row failed and obtain a new reservation/URL on retry. |
| Network failure during upload | Preserve completed rows; offer retry/cancel for the affected row. |
| Completion called twice | Return the already-completed result idempotently without double-counting. |
| Viewer attempts upload | UI action is absent and API returns forbidden without creating metadata or a signed URL. |
| User leaves page | Warn while uploads are active; completed uploads remain valid and abandoned reservations expire/are cleaned up. |

## Acceptance criteria

- Owners can select or drop up to 10 PDFs and see independent statuses and byte progress.
- No more than three files upload concurrently, and one failure does not cancel successful or unrelated files.
- Both client and server enforce PDF-only, non-empty, 25 MiB, ownership, quota, and sibling-name rules.
- The browser uploads directly to private Supabase Storage through a short-lived backend-issued URL.
- A file is listable/searchable/viewable only after access-checked completion verifies Storage metadata and marks it `READY`.
- Conflicts never overwrite or silently rename content; cancel/failure releases reservations and attempts private-object cleanup.

## Related decisions

- [ADR-003: Backend Stack and Managed Services Decision](../Technical_decisions/ADR-003-backend-stack.md)
- [ADR-004: Data Room Database Schema and Capacity Limits](../Technical_decisions/ADR-004-data-room-database-schema.md)
- [FUNCTION-003: Data Room Root Home and Creation Actions](./FUNCTION-003-data-room-root-home-and-creation-actions.md)
- [FUNCTION-008: Nested Folder Navigation and Contents](./FUNCTION-008-nested-folder-navigation-and-contents.md)

