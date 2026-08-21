# Data Room

A private document data room: nested folders, PDF-only files, public and private sharing with
inherited access control and privacy boundaries, global metadata search, and per-file upload
progress.

## How this project was built

Built by the oh-my-claudecode agent orchestration teams. The functional and technical
specifications existed first: the agents implemented against them rather than inventing the
requirements along the way, so the specs were the input to the build, not a write-up produced
afterwards.

Work was split across orchestrated lanes — planning and research, implementation, then a separate
review and verification pass — so that no agent approved its own output. Every behavioural claim
was checked against a running system before a task was called done.

## Design decisions

- **MUI drives all styling.** There is no parallel CSS layer to keep in sync. Theme tokens are the
  single source of truth for colour, spacing, and elevation, which is what makes light/dark/system
  a one-line change rather than a second stylesheet.
- **A single-page app, not server rendering.** The product is a signed-in tool with no public
  content to index, so SSR would add a server runtime and a hydration story for no benefit. A
  static bundle plus a REST API is the simpler thing that fits.
- **One repository, one config.** Frontend and backend share a single `package.json`, one ESLint
  and Prettier setup, and one lockfile. One dependency graph to manage, one commit to review, and
  both services deploy from the same repository.
- **Supabase for authentication.** Email/password, OAuth, password recovery, and JWT verification
  are bought rather than built. The backend only verifies tokens and mirrors the identity locally,
  which removed an entire subsystem from the build without giving up control of the data model.

## Stack

One root `package.json` drives both halves. `frontend/` and `backend/` hold only implementation
code; every dependency, script, and shared config lives at the root, with a TypeScript project per
side (`tsconfig.frontend.json`, `tsconfig.backend.json`).

### Frontend (`frontend/`)

React 19 on Vite 8, TypeScript throughout.

| Concern      | Choice                  | How it is used                                                                                                                |
| ------------ | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| UI           | MUI v9                  | CSS theme variables with a `data` colour-scheme selector, so light/dark/system switches by attribute rather than re-rendering |
| Server state | TanStack Query          | Caches folder listings, search, and share data; mutations invalidate by query key                                             |
| Client state | Zustand                 | Dialog and context-menu state, plus the list/tile/details view preference persisted to `localStorage`                         |
| Forms        | React Hook Form + Zod   | Sign-in, registration, and password changes validate against shared schemas                                                   |
| HTTP         | Axios                   | One client with a request interceptor that attaches the current Supabase access token as a bearer header                      |
| Auth         | `@supabase/supabase-js` | Sessions, OAuth, and password recovery only — every piece of application data goes through the backend                        |
| Routing      | React Router 8          | Declarative routes split into protected, public-only, and share-link trees                                                    |
| Uploads      | react-dropzone          | Drag-and-drop onto the browser, with per-file progress driven by a bounded upload queue                                       |

### Backend (`backend/`)

NestJS 11, served under a configurable `api/v1` prefix.

| Concern     | Choice                              | How it is used                                                                                                       |
| ----------- | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Persistence | Prisma 7 + PostgreSQL               | `@prisma/adapter-pg` driver adapter; migrations carry hand-written triggers, constraints, and a `pg_trgm` GIN index  |
| Auth        | Supabase Auth                       | A global guard verifies bearer tokens with the publishable key and mirrors the identity into a local `app_users` row |
| Files       | Supabase Storage                    | Private bucket, opaque UUID object keys, signed upload URLs out and short-lived signed view URLs back                |
| Email       | Resend                              | Password-recovery links only                                                                                         |
| Validation  | class-validator + class-transformer | Global `ValidationPipe` with `whitelist` and `forbidNonWhitelisted`; Joi validates environment variables at boot     |
| Hardening   | Helmet, `@nestjs/throttler`         | Standard security headers and a global 120-requests-per-minute guard                                                 |
| Docs        | `@nestjs/swagger`                   | Generated OpenAPI with bearer auth, served at `/api/v1/docs`                                                         |
| Health      | `@nestjs/terminus`                  | `/api/v1/health` reports a live database connection                                                                  |

### How the pieces fit

- **Bytes never pass through the API.** An upload reserves a session, the backend returns a signed
  Storage URL, the browser uploads straight to Supabase, and a completion call verifies the stored
  object's real size before the file becomes visible.
- **Counts and sizes are maintained, not computed.** Every mutation updates folder, Data Room, and
  owner counters inside the same transaction, so quota checks and folder statistics stay O(1).
- **Sharing resolves through the tree.** Grants attach to a Data Room or any node and are inherited
  by descendants, except where a node is marked as a privacy boundary that stops inheritance.
- **Names and paths stay private.** Storage keys are UUID-based, so renaming or moving a file
  touches PostgreSQL only and never copies document bytes.

## Data model

```mermaid
erDiagram
    AppUser        ||--o{ DataRoom      : owns
    AppUser        ||--o| OwnerUsage    : "usage counters"
    DataRoom       ||--o{ Node          : contains
    DataRoom       ||--o| DataRoomStats : "root counters"
    DataRoom       ||--o{ ShareGrant    : "shared via"
    Node           ||--o{ Node          : "parent of"
    Node           ||--o| FileObject    : "file bytes"
    Node           ||--o| FolderStats   : "folder counters"
    Node           ||--o{ UploadSession : "reserved by"
    Node           ||--o{ ShareGrant    : "scope of"
    AppUser        ||--o{ ShareGrant    : "recipient of"
```

| Table                              | Holds                                                                                         |
| ---------------------------------- | --------------------------------------------------------------------------------------------- |
| `app_users`                        | Local mirror of a verified Supabase identity, so every foreign key stays inside this database |
| `data_rooms`                       | A top-level owned space; one is marked as the owner's default                                 |
| `nodes`                            | The whole hierarchy — folders and files are the same row shape, distinguished by `kind`       |
| `file_objects`                     | 1:1 with a FILE node: bucket, opaque object key, size, media type, and readiness status       |
| `upload_sessions`                  | A short-lived reservation linking a signed upload URL to its eventual completion              |
| `share_grants`                     | One row per grant, for both named recipients and public links, scoped to a room or a node     |
| `folder_stats` / `data_room_stats` | Maintained direct and subtree counters, plus subtree byte totals                              |
| `owner_usage`                      | Account-level counters that span every room an account owns                                   |

Two shapes carry most of the design. A **file and a folder are the same node row**, so parentage,
naming, and sharing have one implementation instead of two. And **statistics are columns, not
queries** — every mutation updates them in the same transaction that changes the tree.

## How it scales

### How do you compute the total size and item count of a folder including its whole subtree?

It is never computed at read time. `folder_stats` carries `descendant_file_count`,
`descendant_folder_count`, and `descendant_size_bytes` for every folder, and `data_room_stats`
carries the same at the room root.

Every mutation that changes the tree — applies a
delta. A recursive CTE walks from the touched
parent to the root and adds the delta to each ancestor in one statement (project has fix on 10 lvl depth). Reads are a single-row and on load app has all statistic on hand.

### What changes when one Data Room holds 100,000 files?

- **Bucket size and DB scaling** - we can't store all in a single big bucket, we need to think how to scale storage room and scale postgres
- **Review caching** - Mb move homepage data to Redis for speed delivery to user (since most users start from home page)
- **Fast uploads** - Upload files quickly to somewhere with quick file write capability and them move them to regular storage with a job.
- **Listings scoped to one parent.** list a folder, never a whole room, which keeps any single query small.
- **Lazy loading and virtualisation on the client.** Fetch pages on demand, cache them, and render
  only the rows in view.
- **Search index.** Full-text indexing mb FTS with BM25 logic.
- **Retention for operational rows.** Tables that only ever grow, such as upload records, need an
  archival or cleanup policy to stay bounded.
- **Backup plans** - a lot of files need a solid back up and restore strategy.
- **ERR** - project need solid err handling and sync strategy if upload pass but record not inserted

### How does sharing extend to per-user roles (viewer/editor) without remodeling?

The schema already anticipates new roles. `share_grants.role` is a `ShareRole` enum with `VIEWER` and
`EDITOR`, stored per grant, and the resolver already walks the ancestor chain to find which grant
authorises a given node.

## Prerequisites

| Requirement    | Notes                                                                                    |
| -------------- | ---------------------------------------------------------------------------------------- |
| Node.js >= 24  | Enforced by `engines` in `package.json`                                                  |
| npm            | Ships with Node                                                                          |
| PostgreSQL 16+ | Run your own, or use the `postgres` service in `docker-compose.yml`                      |
| Supabase       | A hosted project, or the local stack (see [Local Google sign-in](#local-google-sign-in)) |
| Resend account | Only needed for password-recovery email                                                  |

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Create your environment file

```bash
cp .env.example .env
```

| Variable                                             | Used by           | Notes                                                              |
| ---------------------------------------------------- | ----------------- | ------------------------------------------------------------------ |
| `DATABASE_URL`                                       | Backend           | Defaults to `postgres:postgres@localhost:5432/data_room`           |
| `PORT`, `API_PREFIX`                                 | Backend           | Default `3000` and `api/v1`                                        |
| `SUPABASE_URL`                                       | Backend, frontend | Your Supabase project URL                                          |
| `SUPABASE_PUBLISHABLE_KEY`                           | Backend           | Verifies caller tokens                                             |
| `SUPABASE_SECRET_KEY`                                | Backend           | Signed Storage URLs and recovery links — never sent to the browser |
| `RESEND_API_KEY`, `MAIL_FROM`                        | Backend           | Password-recovery email                                            |
| `APP_BASE_URL`, `CORS_ORIGINS`                       | Backend           | Frontend origin, default `http://localhost:5173`                   |
| `SWAGGER_ENABLED`, `LOG_LEVEL`                       | Backend           | Swagger served at `/api/v1/docs` when enabled                      |
| `VITE_API_BASE_URL`                                  | Frontend          | Where the browser reaches the backend                              |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | Frontend          | Public by design; read at build time                               |

### 3. Prepare the Supabase project

Skip this if you plan to use the local Supabase stack instead.

- **Auth** — enable email/password sign-in. Add `http://localhost:5173/auth/confirm` and
  `http://localhost:5173/auth/recovery` as redirect URLs, plus your deployed frontend origin in
  production.
- **Storage** — create a **private** bucket named `data-room-files` with
  `allowedMimeTypes: ["application/pdf"]` and a file size limit of at least 25 MiB. The backend
  enforces the exact 25 MiB cap itself.

## Running the pieces separately

Each part starts on its own, so you can run only what you need.

### Database

```bash
docker compose up -d postgres   # or point DATABASE_URL at your own instance
npm run db:migrate:deploy       # apply committed migrations (schema, triggers, indexes)
npm run db:generate             # regenerate the Prisma client after schema changes
```

`npm run db:studio` opens Prisma Studio against the same database.

### Backend

Needs the database and a Supabase project.

```bash
npm run dev:backend
```

- API on `http://localhost:3000/api/v1`
- Health check at `/api/v1/health`
- Swagger at `/api/v1/docs` when `SWAGGER_ENABLED=true`

### Frontend

Needs `VITE_API_BASE_URL` to point at a running backend.

```bash
npm run dev:frontend
```

Served on `http://localhost:5173`. The `VITE_*` values are read at build time, so restart the dev
server (or rebuild the image) after changing them.

### Everything at once, in Docker

```bash
docker compose up --build
```

Starts Postgres, backend, and frontend together. The frontend image bakes the `VITE_*` values in as
build args, so re-run with `--build` after editing them.

## Local Google sign-in

Google OAuth against a **local** Supabase stack, so you can test sign-in without touching a hosted
project. `supabase/config.toml` is already configured; you supply the credentials.

### 1. Create a Google OAuth client

In Google Cloud Console, create an OAuth client of type **Web application**:

- **Authorized redirect URIs**: `http://127.0.0.1:54321/auth/v1/callback`
- **Authorized JavaScript origins**: `http://localhost:5173`

### 2. Add the credentials to `.env`

```bash
SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_SECRET=GOCSPX-your-client-secret
```

`supabase/config.toml` reads both through `env(...)`, and the Supabase CLI loads `.env` from the
repository root automatically. The secret never lands in a committed file.

### 3. Start the stack

```bash
supabase start           # first run pulls several GB of images
supabase status -o env   # prints the local API URL and keys
```

This also creates the private `data-room-files` bucket declared in `supabase/config.toml`.

### 4. Point the app at it

Replace these five values in `.env` with the output of `supabase status`:

`SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `VITE_SUPABASE_URL`,
`VITE_SUPABASE_PUBLISHABLE_KEY`.

Leave `DATABASE_URL` alone — the application database is separate from the one Supabase runs for
its own services.

### Notes

- **Run the app on the host, not in Docker, while using the local stack.** A container cannot reach
  the stack at `127.0.0.1:54321`; it would need `host.docker.internal` for the backend while the
  browser still needs `127.0.0.1`, and the two URLs are needlessly awkward to reconcile.
- Local Supabase issues different user IDs than a hosted project, so signing in creates a fresh
  account and default Data Room. Existing rows keyed to the old identity stay in the database but
  become invisible; `npm run db:migrate:reset` gives you a clean slate.
- Email confirmation is off locally, and all outbound mail is captured at `http://localhost:54324`.
- `supabase stop` shuts the stack down. Restore the five `.env` values to switch back to a hosted
  project.

## Ports

| Port          | Service                                      |
| ------------- | -------------------------------------------- |
| `5173`        | Frontend                                     |
| `3000`        | Backend API                                  |
| `5432`        | Application PostgreSQL                       |
| `54321-54324` | Local Supabase stack (API, DB, Studio, mail) |

## Enforced limits

| Limit                      | Value                                      |
| -------------------------- | ------------------------------------------ |
| File type                  | PDF only                                   |
| File size                  | 25 MiB (26,214,400 bytes)                  |
| Account storage            | 150 MiB total across every owned Data Room |
| Folder depth               | 10 levels                                  |
| Files per folder           | 250                                        |
| Subfolders per folder      | 25                                         |
| Active folders per account | 1000                                       |
| Upload session TTL         | 15 minutes                                 |
