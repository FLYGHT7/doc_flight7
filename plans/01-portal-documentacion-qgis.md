# Flight7 QGIS documentation portal

## Main objective

A documentation administrator can sign in to Flight7, create a project or edit its guides, and publish a page with headings, lists, tables, screenshots, and videos using English controls. The team reads the published version in Docusaurus, and Flight7 stores each guide as a versioned `.md` file.

## First-release experience

- **Reading.** Open the catalog, choose a QGIS project, and browse its guides. Each project has a home page and can include requirements, procedures, and common issues.
- **Editing.** Choose **New project**, **New guide**, or open an existing guide to edit it. The form controls the title, summary, and sidebar position. The toolbar offers headings, formatting, links, lists, tables, images, and video. Authors can paste text, drag in screenshots, and edit table cells with the keyboard.
- **Publishing.** The panel saves automatically, shows **Saving…**, **Draft saved**, or an error with a retry option, and provides a private preview. **Publish** starts validation and shows progress. **View published page** appears once the revision is available on the portal.
- **Video.** The first release embeds a video from a pasted URL to an approved provider that the intended audience can access. During the pilot, Flight7 can decide whether to support MP4 uploads and where to host the files.

## Proposed architecture

| Component | Responsibility |
| --- | --- |
| Docusaurus | Builds the static site from Markdown with navigation by project. Readers see the deployed version. |
| Panel at `/admin/` | React and TypeScript application built with Vite. MDXEditor provides visual editing. The browser communicates with the API. |
| API at `/api/` | Node.js, Express, and TypeScript server. It authenticates requests, enforces permissions, and handles projects, drafts, screenshots, and publications. |
| Identity | Email and password sign-in. The initial administrator account is created from `ADMIN_EMAIL` and `ADMIN_PASSWORD`. Administrators create and activate individual accounts. The server enforces the administrator and reader roles. |
| PostgreSQL | Stores drafts, autosave revisions, publication requests, and audit events. Draft content is stored as Markdown. |
| Private storage | Receives draft screenshots. Optimized published images are versioned alongside their guides. The video provider manages playback and permissions. |
| Git and continuous delivery | Keeps published Markdown and images in Git. The repository starts locally. Configure a GitHub remote and Actions for delivery to the VPS, and a GitHub App with a private repository for publishing from the panel. |

The portal uses a single domain with separate routes for reading and administration. The proposal assumes **internal readership by default** until Flight7 confirms the audience. Reader access applies to HTML, JavaScript bundles, images, any future search indexes, deployed previews, and direct origin access. A draft preview requires editing permission.

### Production on the Ubuntu VPS

- Flight7 uses an Ubuntu VPS for production. The proxy terminates HTTPS, serves Docusaurus at `/` and the compiled panel at `/admin/`, and forwards `/api/` to Express. Use Nginx if the VPS needs a proxy for the domain. [Deploy Docusaurus](https://docusaurus.io/docs/deployment) · [Static files and proxying in Nginx](https://nginx.org/en/docs/beginners_guide.html)
- Express listens on loopback and runs under systemd with a service account. The publisher uses its own service unit. In internal mode, the proxy checks reader access before serving static files.
- The automation builds a Docusaurus artifact identified by its commit and transfers it to the VPS. It promotes the new release after checking the files, verifies the guide URL and records the result. The previous release remains available for rollback. Editorial publishing updates the reading site and its images. The panel and API have their own deployment process.

```mermaid
flowchart LR
    admin["Administrator"] --> panel["Panel at /admin"]
    panel --> api["Node.js and Express API"]
    api --> drafts["PostgreSQL drafts"]
    api --> images["Private screenshots"]
    drafts --> publisher
    images --> publisher
    publisher --> git["Markdown and images in Git"]
    git --> build["Docusaurus build"]
    build --> portal["Reading portal"]
    reader["Flight7 team"] --> portal
```

### Planned repository structure

```text
doc_flight7/
├── apps/
│   ├── docs/               # Docusaurus and Markdown guides
│   ├── admin/              # React and Vite panel
│   └── api/                # Node.js and Express, migrations, and publishing
├── packages/
│   └── content/            # Shared Markdown contract
├── .github/
│   └── workflows/
├── plans/
└── README.md
```

The [repository layout plan](02-estructura-de-archivos.md) describes the modules, dependencies, entry points, and order of implementation for phase 1.

Project directories organize navigation. Each guide has a stable identifier and route, such as `/proyectos/inventario-vial/actualizar-capas`. Changing the title preserves links. When an administrator creates a project, the panel generates its home page and category on first publication. The template can ask for the QGIS version, plugins, inputs, and workflow steps. Link QGIS projects, layers, and other large files from locations authorized by Flight7. [Autogenerated sidebars](https://docusaurus.io/docs/sidebar/autogenerated) · [Document metadata](https://docusaurus.io/docs/api/plugins/@docusaurus/plugin-content-docs#markdown-front-matter) · [QGIS manual](https://docs.qgis.org/3.44/en/docs/user_manual/introduction/browser.html)

### Content contract

The interface edits the Markdown body separately from YAML front matter fields such as `title`, `description`, `slug`, and `sidebar_position`. When loading an existing guide, the server retains fields outside the form and checks that the editor can round-trip the body without loss. If a guide contains an unsupported block, the panel shows the reason and retains the source.

The managed format supports paragraphs, headings, emphasis, lists, links, GFM tables, images, and a video directive with a validated provider, identifier, and title. The project's renderer converts the directive to a player. Before saving or publishing, the server parses the document and accepts only the supported nodes and values. Raw HTML, JSX, and unsafe link protocols are outside the contract. [Docusaurus Markdown](https://docusaurus.io/docs/markdown-features#mdx-vs-commonmark) · [MDXEditor directives](https://mdxeditor.dev/editor/docs/custom-directive-editors) · [Docusaurus plugins](https://docusaurus.io/docs/markdown-features/plugins)

### Publication and recovery lifecycle

1. **Save.** The panel stores the draft Markdown, revision number, and Git identifier of the last known document version. The server uses the revision number to detect edits from another tab and lets the author reload or recover the working text.
2. **Prepare.** Publishing freezes the selected revision and creates a request with a unique ID. A worker in the API package runs separately from the HTTP server, reads requests from PostgreSQL, and resumes them after a restart. It serializes promotions and checks whether the Git document has changed since the draft was opened. If it has, the worker keeps the draft and asks the author to reconcile the content.
3. **Validate.** The backend writes the Markdown, metadata, and referenced images in a single commit on the request's branch. It opens a pull request and waits for the build, link, and route checks. It merges the revision after the checks pass under Flight7's repository rules. Deployment credentials live in the production environment.
4. **Deploy.** Automation builds the merged revision, promotes the artifact as a unit, and verifies the guide URL and assets. **Published** requires a confirmed promotion. The request records the commit and deployment. Edits saved after pressing **Publish** remain in the draft.
5. **Recover.** A failed build preserves the draft. Failed verification after promotion restores the previous artifact. After interruption, a retry locates its branch, pull request, and deployment before proceeding from the last confirmed state. An editorial rollback restores the last usable version through a new auditable commit.

## Phase 0 · Decisions and feasibility test

Verify that the team can edit a representative guide and the portal can protect it end to end.

- **Work.** Set up local email sign-in, initialize Git, and confirm the audience and video provider. For production, verify Ubuntu, the domain and DNS, the existing proxy, and VPS deployment access. Ask for a pilot guide with a table, screenshot, and video. Try `markdown.format: 'detect'` and client-side visual editing.
- **References.** Use the Markdown configuration and the React integration, table, and directive examples. [Docusaurus](https://docusaurus.io/docs/markdown-features#mdx-vs-commonmark) · [Editor integration](https://mdxeditor.dev/editor/docs/getting-started#basic-usage) · [Tables](https://mdxeditor.dev/editor/docs/tables) · [Directives](https://mdxeditor.dev/editor/docs/custom-directive-editors)
- **Acceptance.** Approve the infrastructure and access decisions. Open, edit, save, reopen, and build the test guide, preserving its hierarchy, links, table, screenshot caption or alt text, and video reference. Check playback with a test reader account.

## Phase 1 · Repository layout and portal foundation

Organize the three applications and deliver a browsable library so the team can validate how readers find guides.

- **Work.** Follow the [repository layout plan](02-estructura-de-archivos.md) to initialize the TypeScript monorepo with npm workspaces and a lockfile, the React and Vite panel, the Express API, and Docusaurus. Configure autogenerated navigation, stable routes, and an English guide with sample data.
- **References.** Follow the `{ type: 'autogenerated', dirName: '.' }` example. Configure `onBrokenLinks`, `markdown.hooks.onBrokenMarkdownLinks`, and duplicate route handling for the pinned version. Link versioned images relative to their document. [Navigation](https://docusaurus.io/docs/sidebar/autogenerated) · [Configuration](https://docusaurus.io/docs/api/docusaurus-config) · [Images and file links](https://docusaurus.io/docs/markdown-features/assets)
- **Acceptance.** Build all three applications from a clean installation. Open the portal and a guide through navigation and a direct URL. Confirm that the panel and API work at their assigned paths and that an invalid internal link or local asset reference blocks delivery.

## Phase 2 · Portal access and administration

Let the initial administrator sign in and manage the team's access.

- **Work.** Bootstrap the first account from the environment and store passwords with salts and hashes. Protect sessions and enforce roles on every operation. Let administrators create, activate, and disable accounts. Protect the static site according to the agreed audience. Enforce the portal origin for writes.
- **References.** Mount the identity module and apply session and authorization middleware to protected routers. [Express middleware](https://expressjs.com/en/guide/using-middleware/) · [Production security](https://expressjs.com/en/advanced/best-practice-security.html)
- **Acceptance.** The administrator signs in, creates a reader account, and activates it. The reader can visit the catalog and is denied access to editing and publishing. Disabling the account revokes its session. Anonymous users cannot access internal resources by direct URL.

## Phase 3 · Visual editor and drafts

Let authors create and edit guides with familiar controls and resume their work later.

- **Work.** List projects, create projects and guides, and edit existing guides. Add an English toolbar, metadata controls, persistent autosave, and private previews. Use the same content contract to validate a draft and prepare the Docusaurus output. Indicate when local changes are still unsaved.
- **References.** Load MDXEditor and its plugins in the browser. Use `onChange` to capture text and `setMarkdown()` when switching documents. Enable the heading, list, link, and table plugins. [Basic editor integration and API](https://mdxeditor.dev/editor/docs/getting-started#basic-usage) · [Tables](https://mdxeditor.dev/editor/docs/tables)
- **Acceptance.** Create a project and guide through the form, apply formatting, and edit a table with the keyboard. Reload and verify content and metadata. Simulate a network interruption and edits in two tabs, and verify that recent draft changes can be recovered.

## Phase 4 · Screenshots and videos

Let authors illustrate a QGIS procedure with screenshots and a playable video.

- **Work.** Support image selection, paste, and drag-and-drop. Require alt text and check the actual format, size, and dimensions. Save draft images with stable IDs and serve them after session verification. The publisher converts their paths to relative references to versioned files. Keep Markdown image syntax and restrict controls that emit HTML. For video, provide a URL and title dialog that generates a validated directive with a player and fallback link. Agree on caption availability with the content owner.
- **References.** Connect `imagePlugin({ imageUploadHandler })` to authenticated uploads. Use `directivesPlugin` and the toolbar directive example. Register the Docusaurus plugin in `remarkPlugins`. [MDXEditor images](https://mdxeditor.dev/editor/docs/images) · [Directive button](https://mdxeditor.dev/editor/docs/custom-directive-editors#adding-custom-directive-buttons-to-the-toolbar) · [Docusaurus plugins](https://docusaurus.io/docs/markdown-features/plugins)
- **Acceptance.** A screenshot and video survive reopening a draft and appear in the preview and test site. Reader sessions cannot access unpublished screenshots. Invalid files and unsupported providers produce clear errors.

## Phase 5 · Publishing, history, and recovery

Let administrators publish from the panel and see which revision readers are viewing.

- **Work.** Implement publishing with a GitHub App installed on the documentation repository. Validate paths and files in the backend. Commit using `expectedHeadOid` and use a pull request for checks. Record the author, draft revision, commit, deployment, and result. Show state and retry options in the panel. Verify the previous artifact is available for recovery.
- **References.** Use a server-side installation token, `POST /repos/{owner}/{repo}/git/refs`, `createCommitOnBranch`, and `POST /repos/{owner}/{repo}/pulls`. If the host reports deployments to GitHub, query the status associated with the merged revision. [Installation token](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-an-installation-access-token-for-a-github-app) · [Create a branch](https://docs.github.com/en/rest/git/refs#create-a-reference) · [Create a commit](https://docs.github.com/en/graphql/reference/commits#createcommitonbranch) · [Create a pull request](https://docs.github.com/en/rest/pulls/pulls#create-a-pull-request) · [Deployment statuses](https://docs.github.com/en/rest/deployments/statuses#list-deployment-statuses)
- **Acceptance.** Publish and update the pilot guide from the panel. Force a build failure, a repeat attempt, and a deployment interruption. In a test environment that matches VPS routing, check that requests resume without duplicates, readers get a complete site, and an earlier publication can be restored.

## Phase 6 · Flight7 pilot

Confirm with the documentation owner that the portal supports the team's daily work.

- **Work.** Ask the administrator to document a real QGIS procedure without technical help. Verify reading with a second account. Check basic accessibility, backup of drafts and unpublished media, site recovery, and account activation and deactivation. Provide a short user guide and support procedure.
- **References.** Reuse the checks from earlier phases and the VPS deployment and recovery procedures.
- **Acceptance.** The author creates and edits a page with headings, lists, a table, an image, and a video, then saves, previews, and publishes it. A second account finds the guide in the catalog and opens its direct URL. The team verifies the Markdown in Git, rehearses restoration in a test environment, and approves launch.

### After the pilot

Evaluate direct MP4 uploads and transcoding, simultaneous editing, interactive maps, and project-level permissions as Flight7 identifies use cases.
