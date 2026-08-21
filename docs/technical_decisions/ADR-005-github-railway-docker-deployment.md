# ADR-005: GitHub, Railway, Docker, and Environment Configuration

- **Status:** Accepted
- **Date:** 2026-08-20

## Context

The application must be publicly deployed and consist of a React SPA, a NestJS API, PostgreSQL, Supabase Auth, and private Supabase Storage. The repository is a root-controlled monorepo, so deployment must build each application independently without creating application-level package manifests or duplicated configuration.

The project will be kept in GitHub and deployed on Railway. The user has explicitly excluded automated testing and CI workflows from this take-home project.

## Decision

### Hosting topology

One Railway project contains three services:

```text
GitHub repository
       │
       ├── Frontend service ── public Railway domain
       │      Dockerfile.frontend → Vite build → Nginx SPA container
       │
       ├── Backend service ─── public Railway domain
       │      Dockerfile.backend → NestJS container → /api/v1
       │             │
       │             └── private DATABASE_URL reference
       │
       └── Postgres service ── Railway-managed, private only

Supabase project
       ├── Auth
       └── private data-room-files Storage bucket
```

- GitHub `main` is the deployment branch for both application services.
- Railway GitHub autodeploy deploys a new image when a commit is pushed to `main`.
- No GitHub Actions, CI pipeline, coverage reporting, or automated test workflow is created.
- Railway's managed PostgreSQL service is the sole application/domain database used by NestJS.
- Supabase remains responsible only for Auth and private Storage.
- The Railway Postgres service is private. The API connects through Railway private networking; no public database TCP proxy is created for normal operation.

### Docker strategy

All Docker and deployment configuration lives at the repository root:

```text
data-room/
├── Dockerfile.frontend
├── Dockerfile.backend
├── docker-compose.yml
├── nginx.frontend.conf.template
├── .dockerignore
├── .env.example
├── frontend/
├── backend/
└── ...
```

`Dockerfile.frontend` is a multi-stage image:

1. install root dependencies with the lockfile;
2. build the Vite SPA using only public `VITE_*` build arguments;
3. copy the static output into an Nginx production image;
4. use an Nginx template that listens on Railway's injected `PORT` and rewrites unknown routes to `index.html` for SPA navigation.

`Dockerfile.backend` is a multi-stage Node 24 image:

1. install root dependencies with the lockfile;
2. generate Prisma Client and compile the NestJS application;
3. copy only the compiled backend, Prisma schema/migrations, generated client, and production runtime dependencies into a non-root runtime image;
4. start NestJS on `0.0.0.0:$PORT`.

The final backend image retains the Prisma CLI because Railway runs `npm run db:migrate:deploy` as its pre-deploy command. It does not install dependencies at container startup.

`docker-compose.yml` is for local containerized development only. It runs the frontend, backend, and a local PostgreSQL container from the same root `.env` values. Railway production does not deploy this Compose file; its managed Postgres service replaces the local database container.

### Railway service configuration

Both GitHub services use the repository root as their Railway root directory so their Docker builds can access the one root package manifest, lockfile, shared configuration, and the selected Dockerfile.

| Service | Railway Dockerfile variable | Build source | Public domain | Health check |
| --- | --- | --- | --- | --- |
| `Frontend` | `RAILWAY_DOCKERFILE_PATH=Dockerfile.frontend` | GitHub `main` | Required | `/` |
| `Backend` | `RAILWAY_DOCKERFILE_PATH=Dockerfile.backend` | GitHub `main` | Required | `/api/v1/health` |
| `Postgres` | Railway managed database | Railway template | No | Not applicable |

The Backend service has the Railway pre-deploy command:

```text
npm run db:migrate:deploy
```

This applies committed Prisma migrations before the new API starts. The Backend health check must pass before Railway treats the new deployment as ready.

The Frontend and Backend services should use watch paths to avoid unnecessary image builds, but root package/lockfile, Dockerfile, and shared configuration changes must trigger both services.

### Environment files and secrets

The repository contains one root `.env.example` with non-secret placeholder values and comments. It documents every application variable needed for local development.

- `.env` is local-only, is ignored by Git, and is never committed.
- Railway service variables are the production source of truth; copying a production `.env` file into Git is prohibited.
- Railway secrets, especially `DATABASE_URL` and `SUPABASE_SECRET_KEY`, are sealed in Railway.
- Supabase's publishable key and URL are intentionally public and may be present in the built frontend bundle.
- Every `VITE_*` value is a build-time value. Changing one requires a new Frontend image build and deployment.

Required variables are:

| Variable | Scope | Local example / Railway value | Secret |
| --- | --- | --- | --- |
| `NODE_ENV` | Backend | `development` locally, `production` on Railway | No |
| `PORT` | Backend / Frontend container | Local default only; Railway injects it | No |
| `API_PREFIX` | Backend | `api/v1` | No |
| `DATABASE_URL` | Backend | Local Postgres URL; Railway `${{Postgres.DATABASE_URL}}` reference | Yes |
| `SUPABASE_URL` | Backend | Supabase project URL | No |
| `SUPABASE_PUBLISHABLE_KEY` | Backend | Supabase publishable key | No |
| `SUPABASE_SECRET_KEY` | Backend | Supabase secret/service-role key | Yes |
| `RESEND_API_KEY` | Backend | Resend API key for password-recovery email | Yes |
| `MAIL_FROM` | Backend | Verified sender, e.g. `Data Room <no-reply@example.com>` | No |
| `APP_BASE_URL` | Backend | Frontend base URL used in recovery-link redirects | No |
| `CORS_ORIGINS` | Backend | `http://localhost:5173` locally; generated Frontend public URL on Railway | No |
| `SWAGGER_ENABLED` | Backend | `true` locally, `false` on Railway | No |
| `LOG_LEVEL` | Backend | `debug` locally, `info` on Railway | No |
| `VITE_API_BASE_URL` | Frontend build | Local API URL; Backend public URL plus `/api/v1` on Railway | No |
| `VITE_SUPABASE_URL` | Frontend build | Supabase project URL | No |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Frontend build | Supabase publishable key | No |

`DATABASE_PUBLIC_URL`, `PGPASSWORD`, and the Supabase secret key are never supplied to the frontend. The frontend has no direct PostgreSQL access.

### Operational sequence

1. Create a GitHub repository and push the monorepo to `main`.
2. Create one Railway project.
3. Add Railway PostgreSQL and name the service `Postgres`.
4. Add `Backend` and `Frontend` services from the same GitHub repository and select `main` as their deploy branch.
5. Set each service's `RAILWAY_DOCKERFILE_PATH`, variables, health check, and public domain as defined above.
6. Set Backend `DATABASE_URL=${{Postgres.DATABASE_URL}}` as a Railway reference variable; never paste a database URL.
7. Generate the Frontend and Backend public domains, then set `CORS_ORIGINS` and `VITE_API_BASE_URL` to their final HTTPS URLs.
8. Configure Supabase Auth redirect URLs with the final Frontend domain and localhost development URL; configure Google OAuth and a verified Resend sender domain.
9. Deploy Backend first so its migration and health check complete, then deploy Frontend.
10. Manually exercise sign-in, Data Room creation, PDF upload, PDF view, sharing, revocation, and deep-link SPA navigation after deployment.

### Automated-testing boundary

The project intentionally has no automated test runner, test fixtures, coverage tooling, GitHub Actions workflow, or Railway wait-for-CI configuration.

Docker image compilation, Prisma migration application, and Railway health checks remain mandatory deployment safeguards; they are deployment requirements, not a test automation suite. Functional verification is manual and documented in the project README at handoff.

## Alternatives considered

- **Supabase PostgreSQL for application data** — superseded because the deployment decision explicitly standardizes the application API and database on Railway. Supabase remains a focused Auth/Storage provider.
- **Railway Railpack/Nixpacks automatic builds** — rejected because Docker is required and explicit multi-stage images keep local and hosted builds aligned.
- **One combined frontend/backend service** — rejected because the SPA and API have different runtime needs, domains, health checks, and deployment cadence.
- **A publicly exposed PostgreSQL database** — rejected because the API is the only production database client.
- **Runtime `npm install` or migrations inside the API start command** — rejected because startup must use an immutable image and a failed migration must stop deployment before API traffic is switched.
- **GitHub Actions CI or automated tests** — rejected by scope. Railway GitHub autodeploy is the only automation used.

## Consequences

### Benefits

- The deployment is simple: one GitHub repository, one Railway project, three managed services, and one Supabase project.
- Docker makes local and Railway application runtime behavior consistent.
- The database stays private and follows Railway reference variables when credentials rotate.
- Frontend secrets cannot accidentally include a database URL or Supabase secret key.
- No CI/test automation consumes take-home time.

### Trade-offs and risks

- Production relies on two providers: Railway for compute/database and Supabase for identity/storage.
- The Frontend must rebuild for a changed API or Supabase public value because Vite embeds build-time variables.
- Railway pre-deploy migrations require backward-compatible migration discipline in future releases.
- Manual verification can miss regressions that automated tests would catch.
- The project must generate and configure Railway domains before final CORS and Supabase redirect values are known.

### Follow-up work

- Add the root Dockerfiles, Nginx template, Compose file, `.dockerignore`, and `.env.example` during project scaffolding.
- Add root scripts for frontend/backend builds, Prisma client generation, and `db:migrate:deploy`.
- Configure Supabase bucket restrictions from ADR-004 and Auth redirect URLs.
- Create the Railway project and services after the GitHub repository exists.
- Document the exact manual deployment-verification checklist in the root README.

## References

- [Railway Dockerfiles](https://docs.railway.com/builds/dockerfiles)
- [Railway PostgreSQL](https://docs.railway.com/databases/postgresql)
- [Railway variable references](https://docs.railway.com/variables)
- [Railway GitHub autodeploys](https://docs.railway.com/deployments/github-autodeploys)
- [Railway health checks and pre-deploy commands](https://docs.railway.com/overview/advanced-concepts)
- [Railway port binding](https://docs.railway.com/networking/troubleshooting/application-failed-to-respond)
