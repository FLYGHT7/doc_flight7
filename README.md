# Flight7 · QGIS project documentation

Flight7's documentation portal presents the guides for each QGIS project in Docusaurus. Administrators use the panel to manage accounts, edit guides, and publish new versions. Published guides are stored as Markdown files (`.md`) with history in Git.

The monorepo contains Docusaurus in `apps/docs`, a React and Vite administration panel in `apps/admin`, and an Express server in `apps/api`. PostgreSQL stores accounts, sessions, drafts, private screenshots, and publication requests.

During development, the services run locally. In production, the Flight7 Ubuntu VPS also hosts PostgreSQL. The [VPS guide](deploy/README.md) covers the domain, Nginx, systemd, and automated deployment.

## Local development

Use Node.js 26 LTS, npm, PostgreSQL, and ImageMagick with WebP support. From the repository root, install dependencies and prepare the API environment file.

```bash
npm ci
cp -n apps/api/.env.example apps/api/.env
```

Set `DATABASE_URL`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` in `apps/api/.env`. Choose a password of at least 12 characters and no more than 512 bytes. Use `ADMIN_NAME` to customize the display name.

### Start all services with Docker Compose

The project runs PostgreSQL 17 in a local volume and exposes it on `127.0.0.1:55432`. Set `FLIGHT7_LOCAL_DB_PASSWORD` to a local password and use it in `DATABASE_URL` in the format `postgresql://flight7:PASSWORD@127.0.0.1:55432/flight7`. To use a different port, update `FLIGHT7_LOCAL_DB_PORT` and the port in `DATABASE_URL`. With Docker running, start the stack. [Official PostgreSQL image](https://hub.docker.com/_/postgres)

```bash
npm run dev:local
```

The command starts PostgreSQL, runs migrations, initializes the administrator, imports the guides, and starts all three applications. Open `http://127.0.0.1:3000/` for the portal and `http://127.0.0.1:3000/admin/ingresar` to sign in. PostgreSQL stays running and retains its data after the command stops.

### Start with an existing PostgreSQL instance

With `DATABASE_URL` pointing to an available instance, run migrations, create the initial account, and import the guides.

```bash
npm run migrate -w apps/api
npm run bootstrap:admin -w apps/api
npm run import:docs -w apps/api
```

`bootstrap:admin` creates the account once. You can then remove `ADMIN_PASSWORD` from the environment file. The database stores only the password hash. Use a PostgreSQL account dedicated to the project.

Start each application in its own terminal.

| Command | URL |
| --- | --- |
| `npm run dev:docs` | `http://127.0.0.1:3000/` |
| `npm run dev:admin` | `http://127.0.0.1:5173/admin/ingresar` |
| `npm run dev:api` | `http://127.0.0.1:3001/api/health` |

While the services are running, you can also sign in at `http://127.0.0.1:3000/admin/ingresar` on the documentation port. The panel reaches the API through the Vite proxy. To change the Express port, set `PORT` in `apps/api/.env` and start Vite with `FLIGHT7_API_TARGET` pointing to the new port.

## Use the administration panel

1. Sign in with the initial account. Under **Accounts**, create an account and activate it when the user needs access. A **Reader** can view the documentation. An **Administrator** can edit, publish, and manage accounts.
2. Under **Projects**, create a project or open **Road inventory**. Create a guide or open an existing one. Use the editor toolbar to add headings, lists, tables, and screenshots with alt text. To embed a video, paste a YouTube or Vimeo link your team can play.
3. Wait for the panel to confirm the save, then open the preview. If someone else saved the same guide, keep your working text while you review the latest revision.
4. Select **Publish** once the private publishing repository, GitHub App, and VPS are configured. The panel shows the reading link once the worker verifies the active version on the VPS.

## Git and verification

The initial installation can work with drafts before a remote is configured. To initialize a history, run `git init -b main` from the root if the folder lacks a repository. The [VPS guide](deploy/README.md#github-actions-and-editorial-publishing) explains the GitHub integrations.

Check content, types, the development proxy, and production routing.

```bash
npm run test:content
npm run typecheck
npm run build
npm run test:access
npm run verify:dev
npm run verify:build
```

During the pilot, create a reader account and verify that it can open a guide and its assets. Disable it and check that its session is revoked. Publish a guide with a table, a screenshot, and a video from the panel. Confirm the Markdown file in Git and rehearse restoration in the test environment.

## Plans

- [Architecture and implementation plan](plans/01-portal-documentacion-qgis.md)
- [Repository layout and monorepo setup plan](plans/02-estructura-de-archivos.md)
