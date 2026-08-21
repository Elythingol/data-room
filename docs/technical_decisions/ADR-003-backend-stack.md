# ADR-003: Backend Stack and Managed Services Decision

- **Status:** Accepted
- **Date:** 2026-08-20

## Context

The Data Room needs an API that securely manages data rooms, nested folders, file metadata, uploads, PDF access, sharing, and revocation. It must authenticate users, store document bytes outside the application process, and retain relational application data in PostgreSQL.

This is a time-boxed take-home project. The backend should use mature managed services for identity and blob storage, but it must remain the authority for Data Room permissions and business rules. The project should not recreate authentication, object storage, queues, or a generic file-system abstraction when the chosen platform already provides them.

This decision preserves [ADR-001](./ADR-001-file-structure.md): the repository root owns packages, commands, and configuration; `backend/` contains backend implementation only.

## Decision

### Application model

The backend will be a NestJS REST API running on Node.js 24 LTS:

- NestJS modules, controllers, services, guards, DTOs, and dependency injection structure the application.
- REST is the API style for this MVP; GraphQL is not required.
- The API is versioned under `/api/v1` and documented with OpenAPI/Swagger.
- Nest's default Express platform is used. It is sufficient for the expected MVP traffic and avoids framework-specific complexity.
- The backend is stateless. It can be deployed as one service instance for the take-home project and scaled horizontally later.

The backend source layout will follow this shape:

```text
backend/
└── src/
    ├── app/            # Application bootstrap and global configuration
    ├── auth/           # Supabase token guard, current-user decorator, and recovery-link audit flow
    ├── database/       # Prisma service and generated client integration
    ├── storage/        # Supabase Storage client and signed-URL operations
    ├── data-rooms/     # Data Room ownership and listing
    ├── folders/        # Folder tree operations
    ├── files/          # File metadata, upload lifecycle, and document access
    ├── sharing/        # Public-link and permissioned-share access resolution
    ├── search/         # Access-filtered PostgreSQL metadata-name search
    ├── common/         # Shared guards, decorators, DTOs, errors, and utilities
    ├── health/         # Liveness/readiness endpoint
    └── main.ts         # HTTP bootstrap
```

### PostgreSQL and application data

PostgreSQL is the system of record for all Data Room domain data. It is provisioned as a private Railway PostgreSQL service; NestJS is the only application client that reads or writes the domain schema. Supabase remains limited to managed Auth and Storage.

Prisma ORM manages the schema, migrations, generated TypeScript client, and application queries. The initial integration uses Prisma ORM 8 with PostgreSQL and the `pg` driver adapter.

PostgreSQL stores, at minimum:

- Data Rooms and ownership
- application user profiles linked one-to-one to Supabase Auth user IDs, including a verified email lookup key for permissioned sharing
- folders and their parent relationship
- file metadata, opaque storage-object keys, content metadata, status, and timestamps
- public-link tokens and expiry/revocation metadata
- permissioned shares and their roles
- password-recovery request lifecycle metadata; Supabase remains the authority for credentials and token validity

The ownership boundary is strict:

| Component | Owns | Does not own |
| --- | --- | --- |
| Supabase Auth | Credentials, provider identities, Google OAuth, sessions, JWTs, confirmation, and recovery-token validity | Data Rooms, hierarchy, shares, quotas, search, file metadata, or business authorization |
| Supabase Storage | Private PDF bytes and short-lived signed upload/view operations | User-visible paths, names, folder relationships, shares, or application records |
| Railway PostgreSQL | Every application/domain record not owned by Supabase Auth or Storage | Passwords, provider sessions, raw recovery tokens, or PDF bytes |
| NestJS | Business rules, authorization, validation, transactions, search orchestration, and all domain-database access | Credential issuance or blob persistence |

The frontend never reads or writes the Railway PostgreSQL database directly. Supabase client access is limited to authentication and backend-authorized Storage operations.

The database does not store document bytes. The final schema, folder-tree representation, indexes, pagination, subtree statistics, and soft/hard deletion rules are separate technical decisions.

### Authentication

Supabase Auth owns identity, credentials, session refresh, password-reset token validity, and supported identity providers. PostgreSQL records the application-level lifecycle of a requested recovery link without duplicating or replacing Supabase Auth.

- The MVP supports email/password sign-up and sign-in, satisfying the take-home requirement.
- Google OAuth can be enabled through the Supabase provider configuration without adding Passport or a custom OAuth flow.
- The frontend uses `@supabase/supabase-js` with only the Supabase publishable key to complete authentication and refresh sessions.
- The frontend sends the resulting Supabase access token as a Bearer token to the NestJS API.
- A global NestJS authentication guard verifies the token with `supabase.auth.getClaims(token)` and exposes the verified `sub` as the current user ID.
- API routes are protected by default. Only explicitly marked routes—for example, health checks and public-link reads—are exempt.
- NestJS does not issue its own JWTs, store passwords, or implement sign-in or sign-up endpoints.
- `POST /api/v1/auth/password-recovery-requests` is the sole exception: it accepts an email address, applies a stricter rate limit, asks Supabase's server-only Admin API to generate a `recovery` link, records the returned **token hash** and request lifecycle in PostgreSQL, then sends the resulting link through Resend. The configured recovery callback contains the opaque audit-record ID; completion is accepted only for the same recovered Supabase user. The request endpoint always returns the same accepted response, whether or not that email belongs to an account.
- The raw recovery token, action link, and new password are never persisted or logged. Supabase's token expiry and one-time-use rules remain authoritative; the application record is audit and support metadata, not a second credential store.

The backend uses a Supabase publishable key for token verification and a separate Supabase secret/service-role key only inside the storage and recovery-link services. The secret key is never exposed to the frontend, logged, or committed. Resend delivers recovery emails only; it does not store or validate credentials.

### Authorization and sharing

Authentication proves a user identity; it does not grant Data Room access. A small application-owned access resolver will enforce authorization for every Data Room, folder, and file route.

All Data Rooms, folders, and files are private by default. Access exists only through ownership or an active grant. The resolver evaluates:

1. owner access
2. explicit permissioned share for the authenticated user
3. a valid public-link token, where the route supports public access

Owners may create folders, upload files, rename, move, delete, and share. The only recipient role in the MVP is `viewer`, which is read-only. `EDITOR` may remain a reserved schema value for a future iteration but is not accepted by current APIs or displayed by the UI.

Rename changes only PostgreSQL display metadata. Deleting a PDF hard-deletes its node/file metadata and private Storage object. Deleting a folder hard-deletes the selected folder, every nested folder and file recursively, and all shares scoped anywhere inside that subtree; NestJS shows an authoritative impact summary and requires confirmation before the mutation. File move is a same-Data-Room metadata operation; folder move is outside the MVP.

A folder grant is inherited by its descendants unless a descendant node has `blocks_inherited_shares = true`. The nearest such node is a privacy boundary: grants scoped above that node, including a Data Room-wide grant, cannot authorize the node or anything below it. A direct grant on the boundary node can still share that node and its descendants. This rule lets an owner make one selected file or folder subtree private without rewriting every ancestor permission.

This policy layer is intentionally custom rather than using CASL or a generic RBAC/ACL framework: the MVP has a small, explicit permission matrix and hierarchy-aware access rules. A library would add abstraction without removing the need for these domain checks.

### File storage and upload lifecycle

Supabase Storage owns document bytes. The project uses one private bucket named `data-room-files`.

- No public bucket or permanent public document URL is used.
- Each file receives an opaque, UUID-based object key; user-visible names and folder paths are never used as storage keys.
- Renaming or moving a file changes PostgreSQL metadata only. It does not copy or move stored bytes.
- The NestJS API validates the target folder, the caller's permission, filename, declared PDF type, and configured size limit before it issues a short-lived signed upload URL.
- The browser uploads bytes directly to Supabase Storage using the signed URL. This avoids proxying large files through NestJS and supports the frontend's per-file progress UI.
- After upload, the browser calls a completion endpoint. NestJS verifies the object metadata, creates or finalizes the file record, and makes the file available.
- NestJS issues short-lived signed download/view URLs only after it has checked the caller's current access. URLs use the shortest practical expiry because an already-issued Storage signed URL remains valid until it expires even if a share is revoked.
- Delete operations remove application metadata and the matching Storage object. Failed cleanup is logged for manual retry; no background queue is introduced for this MVP.

Supabase bucket-level MIME-type and size restrictions are configured as a second line of defense. Full content inspection, malware scanning, resumable uploads, and file versioning are deliberately outside the initial scope; these are future additions if the optional assignment work is attempted.

The exact PDF-only upload rules and hierarchy quotas are defined in [ADR-004](./ADR-004-data-room-database-schema.md).

No local filesystem, `fs`-based storage adapter, S3 SDK, Multer, or file-manager package is required. Supabase Storage is the blob-store implementation; folders, file names, moves, and shares are domain metadata managed by NestJS and PostgreSQL.

### Global metadata-name search

The `search` module implements the fixed global search described in FUNCTION-002. Search remains inside PostgreSQL; no external search service is needed for the bounded MVP.

#### API contract

- `GET /api/v1/search?q=<query>` is authenticated and searches all Data Rooms the caller owns plus active private shares available to that caller.
- `q` is trimmed, must contain 2–200 characters after trimming, and is normalized with the same canonical helper used for `nodes.name_key`.
- The response contains at most 50 items and a `truncated` boolean. It has no `OFFSET`, page number, or unbounded export.
- Each result contains `nodeId`, `kind`, display `name`, `dataRoomId`, Data Room name, and an already-authorized breadcrumb. It never returns a Storage object key or signed URL.
- Public-link visitors do not use global search. Public navigation is restricted to the explicit shared scope.

#### Query execution

1. Validate and normalize the query in a DTO; reject oversized input and do not execute one-character searches.
2. Escape `%`, `_`, and the SQL escape character before building a contains pattern. Pass every value as a bound parameter; never interpolate query text.
3. Query `nodes.name_key` with case-insensitive `ILIKE`. PostgreSQL enables `pg_trgm` and uses `GIN (name_key gin_trgm_ops)` for contains matching.
4. For `FILE` rows, join `file_objects` and require `status = READY`. Folder rows need no file-object join.
5. Apply ownership/share authorization in the same database query, including the nearest `blocks_inherited_shares` boundary. Filtering after fetching is forbidden because it could leak names or counts and waste work.
6. Rank exact matches first, then prefix matches, then other contains matches; use `name_key` and `id` as stable tie-breakers.
7. Request 51 rows. Return the first 50 and set `truncated = true` when row 51 exists.
8. Build breadcrumbs only for those authorized result IDs with a bounded recursive CTE. A recipient breadcrumb begins at the effective shared scope or privacy boundary and never reveals inaccessible ancestors.

The frontend's two-second debounce is a UX rule, not the backend's protection. The endpoint still uses the global authenticated rate limit, cancellation-safe requests, bounded input, a fixed result cap, and structured request logging without raw private filenames. Search covers metadata names only; extracting or indexing PDF contents is out of scope.

### API safety and observability

The API uses:

- `@nestjs/config` and `joi` to load and validate environment configuration at startup
- `class-validator` and `class-transformer` with a global `ValidationPipe` configured with `transform`, `whitelist`, and `forbidNonWhitelisted`
- `helmet` for HTTP security headers
- `@nestjs/throttler` for global rate limiting, with stricter limits for authentication-adjacent and signed-upload-URL endpoints
- `@nestjs/swagger` for the OpenAPI document and Swagger UI in non-production environments
- Nest's built-in logger with request IDs included in application logs
- `@nestjs/terminus` for a health endpoint that checks the API process and PostgreSQL connectivity

Development CORS allows only the frontend origin. Production CORS is an explicit allowlist; credentials, origins, and exposed headers are not wildcarded.

The in-memory throttle store is acceptable for a single MVP instance. If the API scales to multiple instances, the throttler store must be replaced with a shared Redis-backed implementation.

### Initial package set

| Responsibility | Packages |
| --- | --- |
| NestJS runtime | `@nestjs/common`, `@nestjs/core`, `@nestjs/platform-express`, `reflect-metadata`, `rxjs` |
| Configuration | `@nestjs/config`, `joi` |
| Validation | `class-validator`, `class-transformer` |
| PostgreSQL and ORM | `@prisma/client`, `@prisma/adapter-pg`, `pg`, `prisma` |
| Managed authentication and storage | `@supabase/supabase-js` |
| Transactional recovery email | `resend` |
| API protection | `helmet`, `@nestjs/throttler` |
| API documentation | `@nestjs/swagger` |
| Health checks | `@nestjs/terminus` |

The root `package.json` owns these packages and their scripts. Exact compatible versions are installed and locked during project scaffolding.

### Packages deliberately not included

| Package or approach | Reason |
| --- | --- |
| `@nestjs/passport`, `passport-*`, `@nestjs/jwt`, password hashing packages | Supabase Auth already provides credential handling, OAuth providers, session lifecycle, and access tokens. A second auth system would create competing sources of truth. |
| `multer`, `@nestjs/platform-fastify` multipart support | Files upload directly to Supabase through backend-authorized signed URLs, so NestJS does not receive document streams. |
| AWS S3 SDK or a local filesystem adapter | Supabase Storage is the selected object-storage service. |
| Redis, BullMQ, or a queue package | The MVP has no asynchronous workload that justifies operating more infrastructure. Cleanup failures are logged and retried manually. |
| CASL or a generic RBAC/ACL library | The owner/viewer model and its hierarchy checks are small, application-specific, and clearer as explicit domain code. |
| Elasticsearch or another search service | PostgreSQL `pg_trgm` is sufficient for bounded file/folder metadata-name search. An external engine is reserved for future PDF-content search or measured scale needs. |

## Evaluation of viable options

| Concern | Chosen solution | Viable alternative | Why the chosen solution fits this project |
| --- | --- | --- | --- |
| API framework | NestJS + Express | Fastify, Express alone | NestJS provides modules, controllers, guards, validation, and OpenAPI integration without creating project-specific infrastructure. Express is the lowest-risk Nest adapter for this small API. |
| Identity | Supabase Auth | Nest Passport/local JWT, Clerk/Auth0 | Supabase already supplies email/password and Google OAuth, sessions, password reset, and JWT issuance. It also avoids a second vendor for storage. |
| Auth verification | `supabase.auth.getClaims()` in a Nest guard | Per-request `getUser()`, custom JWT parsing | `getClaims()` verifies the token against Supabase JWT keys and can use cached JWKS for asymmetric keys; it avoids implementing cryptographic verification ourselves. |
| Application database | Railway PostgreSQL + Prisma | Supabase PostgreSQL, TypeORM, raw SQL | Railway hosts the deployed API and private application database together. Prisma supplies migrations and typed queries while preserving PostgreSQL for recursive and indexed queries when needed. |
| Blob storage | Private Supabase Storage bucket | S3, Cloudinary, local disk | It is purpose-built managed object storage, supports private buckets and signed URLs, and reuses the selected identity provider. |
| File transfer | Backend-issued signed URLs and direct browser upload | Proxy every upload through NestJS | Direct upload keeps the API stateless and supports progress without handling large streams in the application service. |
| Authorization | Small domain access resolver | Storage RLS alone, CASL | Sharing semantics belong to the relational domain model. The resolver makes the same decision before metadata and signed-URL access, while Supabase Storage remains private. |

## Alternatives considered

- **A separate custom authentication module in NestJS** — rejected because Supabase Auth already covers the required login flows, token refresh, password reset, and OAuth providers.
- **Frontend-only `resetPasswordForEmail()`** — rejected because Supabase can send the email directly, but the application could not safely record the provider-issued recovery-token hash in its Railway PostgreSQL database. A minimal server-only link-generation and Resend delivery path fulfils the tracking requirement without storing passwords or implementing credential validation.
- **Direct frontend access to Supabase PostgreSQL or generated REST APIs** — rejected because NestJS must centrally enforce the Data Room's folder and sharing rules.
- **A public Storage bucket** — rejected because Data Room documents are sensitive and would be available to anyone who obtains an object URL.
- **Server-side file uploads through NestJS** — rejected because it adds streaming, memory, timeout, and scaling concerns without improving the MVP user experience.
- **S3-compatible storage through the AWS SDK** — rejected because it adds a second storage integration when Supabase Storage meets the project requirements.
- **A dedicated authorization library** — rejected because the initial owner/viewer rules are small and hierarchy-specific.
- **Queues, antivirus scanning, versioning, and PDF-content search in the first iteration** — rejected as optional or future work that would exceed the take-home scope. Metadata-name search remains in scope and is implemented with PostgreSQL.

## Consequences

### Benefits

- The backend owns every Data Room authorization decision while managed services own credentials and document bytes.
- Railway hosts the deployed API and PostgreSQL, while Supabase hosts identity and document storage.
- File rename and move operations are fast database updates rather than object copies.
- Private documents are served only through access-checked, short-lived URLs.
- The package set stays small and purpose-driven.

### Trade-offs and risks

- Supabase is an external dependency only for managed Auth and private Storage; Railway PostgreSQL is the sole application/domain database.
- Revoking a share cannot invalidate an already-issued Storage signed URL; short expiries limit the exposure window.
- Direct browser uploads validate file metadata before transfer, but full file-content scanning is deferred.
- Immediate object deletion can leave an orphaned object or metadata record if a later operation fails; cleanup is a known operational follow-up.
- The in-memory rate limiter is not shared across multiple API instances.

### Follow-up work

- Implement the accepted PostgreSQL data model, constraints, indexes, subtree statistics, privacy boundaries, and pagination strategy from ADR-004.
- Define the REST resource and error-response contracts.
- Keep authentication, upload, file conflict, move, delete, search, and sharing API contracts aligned with their accepted functional descriptions.
- Configure the Supabase project: Auth providers, private bucket restrictions, redirect URLs, and secrets.
- Define deployment topology, environment variables, and CORS origins.

## References

- [NestJS authentication](https://docs.nestjs.com/security/authentication)
- [NestJS validation](https://docs.nestjs.com/techniques/validation)
- [NestJS rate limiting](https://docs.nestjs.com/security/rate-limiting)
- [NestJS OpenAPI](https://docs.nestjs.com/openapi/introduction)
- [Supabase JWT guidance](https://supabase.com/docs/guides/auth/jwts)
- [Supabase `getClaims`](https://supabase.com/docs/reference/javascript/auth-getclaims)
- [Supabase Storage buckets](https://supabase.com/docs/guides/storage/buckets/fundamentals)
- [Supabase signed URLs](https://supabase.com/docs/guides/storage/serving/downloads)
- [Prisma with NestJS](https://docs.prisma.io/docs/guides/frameworks/nestjs)
