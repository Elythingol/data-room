# ADR-002: Frontend Stack Decision

- **Status:** Accepted
- **Date:** 2026-08-20

## Context

The Data Room frontend must provide an authenticated, responsive file-management experience with nested navigation, uploads with per-file progress, PDF viewing, sharing controls, and clear loading, empty, error, and destructive-action states.

The application does not currently require server-side rendering, static generation, or React Server Components. It should use a conventional React page structure and remain straightforward to develop and deploy as a browser application.

This decision must preserve [ADR-001](./ADR-001-file-structure.md): frontend dependencies, commands, and configuration are owned by the repository root, while `frontend/` contains the frontend implementation.

## Decision

### Application model

The frontend will be a client-rendered single-page application (SPA):

- React 19 with TypeScript in strict mode
- Vite as the development server and production bundler
- React Router in declarative mode for client-side routes, nested layouts, route parameters, and not-found handling
- no server-side rendering, static-site generation, React Server Components, or frontend meta-framework
- production hosting must rewrite unknown application routes to the SPA `index.html`

The initial React version is React 19.2. Package patch versions will be locked in the root lockfile when the application is scaffolded.

### UI and styling

Material UI is the component and styling system:

- `@mui/material` v9, using the latest stable v9 release when dependencies are installed; v9.2.0 is the current verified release
- `@mui/icons-material` at the matching major version
- `@emotion/react` and `@emotion/styled`, the default Material UI styling engine
- one application theme supplied through `ThemeProvider`
- `CssBaseline` for consistent browser defaults
- MUI components, theme tokens, and the `sx`/`styled` APIs for application styling

Global design decisions such as colors, typography, spacing, component variants, breakpoints, and focus behavior belong in the shared frontend theme. Feature components must not introduce a competing styling system.

The shared MUI theme must define light and dark `colorSchemes` with CSS variables enabled. The application defaults to the operating-system preference and persists a user's explicit choice locally through MUI's color-scheme storage. A fixed, labelled control in the authenticated application bar must remain visible while the user scrolls and toggle the effective light/dark scheme.

MUI X packages will only be added if a functional requirement needs a component that Material UI Core cannot reasonably provide. Paid MUI X packages are not part of the initial stack.

### State ownership

State will be split by ownership:

- **Zustand** manages shared client-only state, such as drawer/dialog visibility, selected items, upload queue UI, view preferences, and other cross-component interaction state.
- **TanStack Query for React** manages server state, including data rooms, folders, files, shares, current-user data, caching, loading/error state, mutations, invalidation, and pagination.
- **React component state** manages state local to one component.
- **URL state** manages navigable state such as the current data room, folder, selected file, page, search query, and filters when those values should survive refreshes or be shareable.

Backend resources must not be copied into Zustand as a second cache. Zustand stores should be small and organized by feature or responsibility rather than placed in one global catch-all store.

### Forms and validation

- React Hook Form manages form state and submission.
- Zod defines client-side input schemas.
- `@hookform/resolvers` connects Zod schemas to React Hook Form.
- Backend validation remains authoritative; frontend validation exists to provide immediate, accessible feedback.

This applies to authentication, folder naming, file renaming, sharing, and other user-input flows.

### API access and uploads

- `@supabase/supabase-js` manages Supabase Auth sign-up, sign-in, OAuth redirect, session persistence, and token refresh in the browser. It is initialized with the public Supabase URL and publishable key only.
- Axios is the browser HTTP client for the NestJS API and Storage signed-upload requests.
- A typed API layer under `frontend/src/api/` owns the base URL, authentication handling, error normalization, and request functions.
- TanStack Query hooks call the API layer; page and presentation components do not call Axios directly.
- The API layer attaches the current Supabase access token to protected NestJS requests.
- Axios upload progress events support the required per-file upload progress UI.
- `react-dropzone` handles file selection and drag-and-drop interaction; upload orchestration remains application code.

### PDF viewing

- The application uses the browser’s native PDF renderer inside an accessible `<iframe>` rather than bundling a PDF rendering library.
- NestJS returns a short-lived, access-checked view URL. The frontend places that URL in the frame only after its metadata/view request succeeds; it does not download the PDF bytes into JavaScript.
- The frame uses a descriptive title and restrictive referrer policy. Browser-native page, zoom, search, and print controls are sufficient for this MVP.
- The viewer supports loading, failure/expired URL, unsupported-inline-view, and access-revoked states, plus an open-in-new-tab fallback.

Detailed viewer controls and behavior will be defined in a functional description.

### Frontend implementation structure

The frontend uses pages for route-level composition and features for domain behavior:

```text
frontend/
├── index.html
├── public/
└── src/
    ├── app/          # Application bootstrap and providers
    ├── routes/       # Route definitions and access boundaries
    ├── pages/        # Route-level page components
    ├── layouts/      # Shared page shells
    ├── features/     # Domain workflows and feature-specific components
    ├── components/   # Reusable presentation components
    ├── api/          # HTTP client, request functions, and API contracts
    ├── stores/       # Zustand client-state stores
    ├── hooks/        # Shared React hooks
    ├── theme/        # MUI theme and design tokens
    ├── types/        # Shared frontend types
    ├── utils/        # Framework-independent helpers
    ├── assets/       # Bundled images and fonts
    └── main.tsx      # Browser entry point
```

Feature-specific components, hooks, schemas, and query hooks stay inside their feature. A module moves to a shared directory only after it has a real cross-feature consumer.

Pages coordinate layouts and features but should not contain low-level API, validation, or reusable presentation logic.

### Build tooling

The root command surface will include only the tooling needed to compile and format the project:

- TypeScript type checking with `tsc --noEmit`, because Vite transpiles TypeScript but does not type-check it
- ESLint for static analysis
- Prettier for formatting

All related packages and configuration remain at the repository root according to ADR-001.

The project does not include automated frontend test tooling, test scripts, coverage, fixtures, or CI workflows. Frontend behavior is verified manually during the take-home delivery process.

## Initial package set

| Responsibility | Packages |
| --- | --- |
| UI runtime | `react`, `react-dom` |
| Build | `vite`, `@vitejs/plugin-react`, `typescript` |
| Routing | `react-router` |
| UI and styling | `@mui/material`, `@mui/icons-material`, `@emotion/react`, `@emotion/styled` |
| Client state | `zustand` |
| Server state | `@tanstack/react-query` |
| Forms and schemas | `react-hook-form`, `zod`, `@hookform/resolvers` |
| HTTP and upload progress | `axios` |
| Authentication client | `@supabase/supabase-js` |
| Drag and drop | `react-dropzone` |

Exact compatible versions will be installed and locked together during project scaffolding. Packages not listed here require a new or amended technical decision when they materially change the architecture.

## Alternatives considered

- **Next.js or another SSR-capable meta-framework** — rejected because the current product is an authenticated application and does not need SSR, static generation, or server components.
- **Zustand for both client and server state** — rejected because it would require custom caching, invalidation, retry, pagination, and request lifecycle logic.
- **Redux Toolkit** — rejected because the expected client-only global state is small and Zustand provides the required behavior with less ceremony.
- **CSS Modules, Tailwind CSS, or styled-components as a second styling system** — rejected to keep components and design tokens within one MUI-based system.
- **Native `fetch` as the only HTTP mechanism** — rejected for the initial implementation because per-file upload progress is a core requirement and Axios provides a consistent progress API.
- **A framework-specific folder convention without `pages/`** — rejected because explicit page-level composition is desired and keeps route ownership easy to discover.
- **`react-pdf` / PDF.js** — rejected because native browser PDF rendering covers the required in-browser review and avoids a large client dependency, worker configuration, and custom viewer controls for this take-home.

## Consequences

### Benefits

- The application remains a conventional React SPA with a shallow learning curve.
- MUI provides accessible, consistent building blocks and a centralized theme.
- Zustand remains focused on browser interaction state while TanStack Query handles remote data correctly.
- Routing, forms, uploads, and native browser PDF viewing have explicit owners.
- The folder structure separates route composition, feature behavior, shared UI, and infrastructure.

### Trade-offs and risks

- Client rendering requires a JavaScript-capable browser and an SPA fallback on the hosting platform.
- Authentication and route protection happen after the application loads; the backend must enforce every authorization rule independently.
- MUI v9 targets modern browsers, so legacy-browser support is outside the initial scope.
- Multiple focused libraries increase the package count, although each covers a requirement that would otherwise need custom infrastructure.
- Native PDF rendering varies by browser and device; an open-in-new-tab fallback is required when inline preview is unavailable.

### Follow-up work

- Define authentication screens and protected-route behavior.
- Define the Data Room browser page and its component interactions.
- Define upload queue, conflict handling, and progress behavior.
- Define PDF viewer controls and error states.
- Define any future account-level preference synchronization separately; color-mode selection is browser-local initially.
- Define the frontend-to-backend API contract.
- Define the root scripts and configuration after the package-manager decision.

## References

- [React versions](https://react.dev/versions)
- [Vite getting started](https://vite.dev/guide/)
- [Vite TypeScript behavior](https://vite.dev/guide/features#typescript)
- [Material UI versions](https://mui.com/material-ui/getting-started/versions/)
- [Material UI installation](https://mui.com/material-ui/getting-started/installation/)
- [React Router SPA guidance](https://reactrouter.com/how-to/spa)
- [React Router declarative installation](https://reactrouter.com/start/declarative/installation)
- [Zustand documentation](https://zustand.docs.pmnd.rs/)
- [TanStack Query and client state](https://tanstack.com/query/latest/docs/framework/react/guides/does-this-replace-client-state)
