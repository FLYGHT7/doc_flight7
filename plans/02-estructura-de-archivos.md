# Repository layout and monorepo setup

## Main objective

Give the Flight7 team a repository they can install and run to open the Docusaurus portal and verify that the administration panel communicates with the API. The layout identifies where each part of the [overall architecture](01-portal-documentacion-qgis.md) will be implemented.

## Planned layout

```text
doc_flight7/
├── package.json                    # npm workspaces and commands for all three apps
├── package-lock.json
├── tsconfig.base.json              # Shared TypeScript settings
├── .gitignore
├── apps/
│   ├── docs/
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   ├── docusaurus.config.ts
│   │   ├── sidebars.ts
│   │   ├── docs/
│   │   │   └── proyectos/
│   │   │       └── inventario-vial/
│   │   │           ├── _category_.json
│   │   │           ├── index.md
│   │   │           ├── actualizar-capas.md
│   │   │           └── media/       # Published screenshots for this project
│   │   ├── src/
│   │   │   ├── pages/index.tsx      # Catalog
│   │   │   └── plugins/video.ts    # Video directive renderer
│   │   └── static/                 # Shared portal assets
│   ├── admin/
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   ├── index.html
│   │   ├── vite.config.ts
│   │   └── src/
│   │       ├── main.tsx            # React entry point
│   │       ├── app/router.tsx
│   │       ├── lib/api-client.ts   # HTTP requests to /api
│   │       └── features/
│   │           ├── auth/
│   │           ├── projects/
│   │           ├── editor/
│   │           └── publishing/
│   └── api/
│       ├── package.json
│       ├── tsconfig.json
│       ├── .env.example
│       ├── migrations/
│       └── src/
│           ├── app.ts             # Creates the Express app and mounts routers
│           ├── server.ts          # HTTP configuration and listener
│           ├── worker.ts          # Publishing worker entry point
│           ├── config/env.ts
│           ├── db/pool.ts
│           ├── http/middleware/
│           └── modules/
│               ├── auth/
│               ├── projects/
│               ├── documents/
│               ├── media/
│               └── publishing/
├── packages/
│   └── content/
│       ├── package.json
│       ├── tsconfig.json
│       └── src/
│           ├── front-matter.ts
│           ├── markdown-policy.ts
│           └── video-directive.ts
├── .github/
│   └── workflows/
│       └── ci.yml
├── plans/
└── README.md
```

The tree shows the target layout. The first delivery creates the entry points, shared configuration, and a sample guide. Business modules, migrations, the publishing worker, and the shared package join the repository in the phase that first needs them.

## Responsibilities and dependencies

| Area | Contents |
| --- | --- |
| `apps/docs` | Docusaurus, navigation, published Markdown, and rendering. The reading site builds without a running Express instance. |
| `apps/admin` | Screens and UI state. Each feature groups its components and requests. `api-client.ts` centralizes transport and common errors. |
| `apps/api` | Sessions, permissions, server-side validation, storage, and publishing services. Each module groups its routes, operations, and data access as needed. For example, `documents.routes.ts` validates the request and calls `documents.service.ts`, which saves through `documents.repository.ts`. |
| `packages/content` | Shared Markdown, metadata, and video contract. Export functions that work in their consumers' environments. PostgreSQL access, secrets, and provider credentials belong in the API. |

The panel connects to Express over HTTP. Applications import the shared functions through the package's public exports. Express's `app.ts` creates the application for tests without opening a fixed port. `server.ts` starts the server, and `worker.ts` processes queued publications from the same codebase.

| Production path | Handler |
| --- | --- |
| `/` and `/proyectos/…` | The Ubuntu VPS proxy serves the compiled Docusaurus site. |
| `/admin/` and its subpaths | The proxy serves the Vite-built React application and returns the panel HTML for direct visits to valid client routes. |
| `/api/…` | The proxy forwards the request to Express on loopback. Errors and unknown routes return JSON with their HTTP status. |

Vite serves and builds the panel with a base path of `/admin/`. In development, Docusaurus proxies `/admin/` and `/api/` to Vite, and Vite forwards `/api/` to Express. In production, the VPS proxy preserves the same paths under one domain. The client bundle includes `VITE_*` variables, so those variables contain only public settings. [Base path](https://vite.dev/guide/build#public-base-path) · [Development proxy](https://vite.dev/config/server-options#server-proxy) · [Environment variables](https://vite.dev/guide/env-and-mode#env-variables)

## Phase 0 · Verify tools and mount points

Confirm that the applications install together and that each can serve its designated routes without interfering with the others.

- Choose a Node.js LTS release compatible with the locked versions of Vite, Express, and Docusaurus. Use the same version in development and CI.
- Use root `package.json` workspaces, Vite with the React TypeScript template, and `express.Router()` for API modules. [npm workspaces](https://docs.npmjs.com/cli/v11/using-npm/workspaces/) · [Vite templates](https://vite.dev/guide/#scaffolding-your-first-vite-project) · [Express routing](https://expressjs.com/en/5x/guide/routing/)
- **Acceptance.** Record the Node version, startup commands, and production path assignments.

## Phase 1 · Create the monorepo and entry points

Deliver all three applications with a reproducible installation.

- Create a private root manifest with the three workspaces and a single `package-lock.json`. Each application declares its dependencies and TypeScript settings. Define development, build, and type-check commands at the root.
- Create `apps/docs` with a home page and sample guide, `apps/admin` with its React entry point, and `apps/api` with `app.ts`, `server.ts`, and `GET /api/health`. Connect the panel to that route to verify the HTTP path. [npm workspaces](https://docs.npmjs.com/cli/v11/using-npm/workspaces/) · [Express routing](https://expressjs.com/en/5x/guide/routing/) · [Docusaurus navigation](https://docusaurus.io/docs/sidebar/autogenerated)
- **Acceptance.** `npm ci` installs the repository from the root. Docusaurus shows the guide, Vite serves the panel, and the panel receives JSON from Express through the development proxy.

## Phase 2 · Verify the production build

Confirm that a guide, the panel, and the API work under the paths Flight7 will use.

- Configure CI to install from the lockfile, check types, and build all three applications. Serve the built artifacts in a test environment using the routing described above. [Vite builds](https://vite.dev/guide/build) · [Docusaurus deployment](https://docusaurus.io/docs/deployment)
- **Acceptance.** Open the sample guide and an internal panel route directly. Verify that Vite assets load below `/admin/`, `/api/health` returns JSON, and an unknown API route still returns a JSON 404. Add the remaining modules during the access, editing, media, and publishing phases in the overall plan.
