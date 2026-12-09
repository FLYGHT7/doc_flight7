# Production on the Flight7 Ubuntu VPS

The VPS serves public Docusaurus pages and assets at `/` and the administration panel at `/admin/`. Nginx proxies `/api/` to Express at `127.0.0.1:3001`. Editing, publishing, draft previews, and unpublished screenshots require an administrator session.

Share the direct sign-in URL `/admin/ingresar` with authorized users.

## Prepare the VPS

1. Choose a domain and configure HTTPS. Adapt [flight7.nginx.conf](flight7.nginx.conf) with the real domain and certificate paths. Run `nginx -t` before reloading.
2. Install Node 26 and ImageMagick. Adjust the Node path in the systemd units and set `IMAGE_CONVERT_BIN` to match the ImageMagick executable. Create the `flight7` API service account, the `flight7-publisher` worker account, and the `flight7-deploy` account that receives documentation releases.
3. Install and build the application in `/srv/flight7/app`. Configure `/etc/flight7/api.env` using the [example environment file](../apps/api/.env.example). Set `SITE_ORIGIN` to the HTTPS origin without a trailing slash. Run migrations and initialize the administrator as described in the main README, explicitly loading the production environment file. Start the API with [flight7-api.service](flight7-api.service).
4. Build the panel with `npm run build --workspace apps/admin`. Copy the contents of `apps/admin/dist/` into `/srv/flight7/panel/current/admin/`. Nginx needs read access to that directory.
5. Prepare `/srv/flight7/docs/releases` and `/srv/flight7/docs` so `flight7-deploy` can create releases and update promotion links. Ensure Nginx can traverse the directories and read artifacts. Install [receive-docs.py](receive-docs.py) as a root-owned executable at `/usr/local/libexec/flight7-receive-docs`. Nginx serves the active release internally at `127.0.0.1:8091` for verification.

## GitHub Actions and editorial publishing

1. The [documentation deployment workflow](../.github/workflows/deploy-docs.yml) builds and ships the reading site. Add the public part of the GitHub Actions deploy key to the `flight7-deploy` account with the forced command below. Store the private key and verified VPS host key as the Actions secrets `DOCS_VPS_SSH_KEY` and `DOCS_VPS_KNOWN_HOSTS`. Set the repository variables `DOCS_VPS_HOST`, `DOCS_SITE_URL`, and `DOCS_DEPLOY_ENABLED=true` when the destination is ready.
2. To enable publishing from the administration panel, configure a private documentation repository. Protect `main`, require CI and an up-to-date publishing branch, enable squash merges, and apply the rules to the GitHub App. Install the GitHub App on that repository with write access to Contents, Pull requests, and Actions. The Actions permission allows failed runs to be retried.
3. Set `GITHUB_APP_ID`, `GITHUB_APP_INSTALLATION_ID`, `GITHUB_APP_PRIVATE_KEY_FILE`, and `GITHUB_REPOSITORY` for the API and publisher. Store the installation private key in a VPS file readable only by the publisher account. The [flight7-publisher.service](flight7-publisher.service) unit loads the common environment and the publisher-specific environment. Use `DOCS_VERIFY_ORIGIN` to configure the internal verification origin when needed.

```text
restrict,command="/usr/local/libexec/flight7-receive-docs" ssh-ed25519 PUBLIC_KEY
```

The worker confirms publication once the deployment run succeeds and the VPS serves the corresponding commit and guide. The installer retains the previous artifact and restores it if verification fails. The next deployment recovers any interrupted promotion.

## Update the API and administration panel

The documentation workflow deploys the reading site. After an application change, also deploy the API and the panel from the desired revision. On the VPS, verify that `/srv/flight7/app` is clean, point its Git origin to the production repository, and fast-forward it to the approved commit. For a release that also updates the guides, verify the same commit at `http://127.0.0.1:8091/flight7-revision`. Keep the environment files outside the checkout.

1. Back up PostgreSQL. Run `npm ci` and build `apps/api` and `apps/admin` as the unprivileged build account. Verify the builds before replacing the live panel or restarting the service.
2. In `/srv/flight7/app/apps/api`, run `/usr/local/bin/node --env-file=/etc/flight7/api.env src/db/migrate.ts` as `flight7`. The English seed migration updates original published guides that have no newer draft or active publication. It records a new revision and retains the earlier history. Review any existing edited drafts separately.
3. Copy the new panel assets into `/srv/flight7/panel/current/admin/` before replacing `index.html`. Retain the previous hashed assets for open browser sessions. Restart `flight7-api` and, if installed and active, `flight7-publisher`. Check the API, the panel, and a guide using a real browser session.

## Recovery and verification

- For an artifact rollback, run `sudo -u flight7-deploy /usr/local/libexec/flight7-receive-docs --rollback` on the VPS. Check the catalog and a guide URL in an anonymous browser session.
- For an editorial rollback, restore an earlier publication as a draft from the history, review it, and publish the revision. This records the change in Git.
- Back up PostgreSQL and VPS configuration to storage with Flight7-approved access. Rehearse restoration in a test environment before the pilot.
- Confirm that an anonymous visit to the catalog, a guide, and its published images returns HTTP 200. Check that the sign-in form opens and that requests to `/api/projects` without a session return HTTP 401. Only administrators can edit and publish. If a publication stalls, check the panel status and the commit's GitHub Actions runs.
