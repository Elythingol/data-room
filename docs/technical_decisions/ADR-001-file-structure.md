# ADR-001: File Structure Decision

- **Status:** Accepted
- **Date:** 2026-08-20

## Context

The Data Room is a full-stack application with a frontend and a backend. Both parts need to be developed, validated, and deployed independently while remaining easy to operate as one project.

Repository-level commands, dependencies, and configuration should be discoverable from one place. The frontend and backend directories should contain product implementation rather than duplicated tooling or repository configuration.

## Decision

The project will use a monorepo with two top-level implementation directories:

```text
data-room/
├── frontend/          # Frontend application implementation
├── backend/           # Backend application implementation
├── docs/
│   ├── README.md                       # Documentation index
│   ├── Technical_decisions/            # Architecture, technologies, packages, and operations
│   └── functional-descriptions/        # User behavior, states, flows, and acceptance criteria
├── package.json       # Dependencies and commands for the whole repository
├── package-lock.json  # Dependency lockfile, when generated
└── ...                # Shared configuration files
```

The repository will follow these rules:

- `frontend/` and `backend/` are direct children of the repository root.
- A single root `package.json` owns dependencies and scripts for both applications.
- Application-level `package.json` files will not be added.
- Development, build, lint, type-check, test, database, and deployment commands are run through root-level scripts.
- Shared configuration is stored at the repository root. This includes TypeScript, linting, formatting, environment, container, and other cross-project tooling configuration.
- Frontend-only and backend-only configuration remains at the root when the underlying tool supports an explicit project path or config reference.
- `frontend/` and `backend/` contain only implementation assets that naturally belong to their applications, such as source code, framework entry points, migrations, and static assets.
- Technical decisions and functional descriptions are stored in their respective `docs/` subfolders and indexed by `docs/README.md`.

The exact frameworks, package manager, script names, and deployment configuration will be selected in later decisions. They must preserve this root-controlled structure.

## Alternatives considered

- **Separate repositories** — rejected because they duplicate tooling and make coordinated full-stack changes harder to review and run.
- **Workspace packages with an application-level `package.json` in each directory** — rejected because dependencies and commands would no longer be controlled exclusively from the root.
- **An `apps/frontend` and `apps/backend` hierarchy** — rejected because the extra `apps/` level provides little value for a monorepo containing only two applications.
- **Configuration inside each application directory** — rejected because it mixes repository tooling with application implementation and encourages duplicated configuration.

## Consequences

### Benefits

- One installation and one command surface operate the complete project.
- Frontend and backend changes can be reviewed and versioned together.
- Shared standards are configured once.
- Application directories stay focused on solution implementation.
- The shallow structure is easy to navigate during a time-boxed take-home project.

### Trade-offs and risks

- All dependencies share one manifest, so frontend and backend dependency ownership must remain clearly grouped and documented.
- Some frameworks assume configuration lives beside an application and may require explicit root-level paths.
- Independent deployments must target the appropriate root scripts and application directories.
- A single lockfile couples dependency updates across both applications.

### Follow-up work

- Select the frontend and backend frameworks.
- Select the package manager and define the root command naming convention.
- Decide the root configuration files required by the selected frameworks.
- Define deployment boundaries for the frontend and backend.
