# Deploying optional clip support

The existing public URL serves the gift. The owner console uses `/soporte` on that same origin. Configure one Node web service and a separate PostgreSQL database. All PostgreSQL access stays on the server. This directory is the complete build context. The platform only needs this directory, its Dockerfile and runtime environment variables. An unconfigured service serves the ordinary editor.

## Automatic deployment

Choose `web/` as the source directory in the hosting service. For a standalone copy of this directory use its root. Automatic Dockerfile detection should find [Dockerfile](Dockerfile). The service listens on internal port 8080. The equivalent local build from this directory is `docker build -t domi-web .`. All COPY paths are relative to this [Docker build context](https://docs.docker.com/build/concepts/context/). There are no repository-root dependencies or extra build steps.

The existing editor is `index.html`. The service maps `/soporte` to `soporte.html`. The API and PostgreSQL adapter live in `server/`. Use the Node service to restrict public files. Never serve the entire source tree from a generic static file server.

## Operator setup

1. Provision a dedicated PostgreSQL database with a private connection string. Use a dedicated role with CONNECT and CREATE on this database so it can create and own the `domi_support` schema. The app creates tables and indexes at startup. No superuser or extensions are required. Use a private network between the services and restrict database access to the web service.
2. In the web service's secret or environment settings, use [.env.example](.env.example) as the template. Keep credentials out of the repository, frontend, public files, request logs and browser build variables. The database URL must include the database name. URL-encode special characters in the user and password.
3. Set `PUBLIC_ORIGIN` to `https://domi.aguasiquique.cl` with no path (one trailing slash is accepted). Set `DATABASE_URL` to the PostgreSQL connection URI. Use `?sslmode=verify-full` for TLS with a matching hostname and trusted certificate. The service also enforces certificate verification for `require`. A URI with no TLS mode or `sslmode=disable` uses plain TCP and is appropriate only inside an isolated trusted network. Other query parameters are discarded. Use a direct connection.
4. Generate an independent random `PANEL_PASSWORD` (32–256 characters) and save it in a password manager. Run the following locally, away from shared logs.

```sh
pnpm --silent exec node -p "require('node:crypto').randomBytes(32).toString('base64url')"
```

5. Deploy this directory with the detected Dockerfile. For a manual Compose deployment, [support.compose.yaml](support.compose.yaml) defines the same web service as `gift`. The container runs as the unprivileged Node user and requires no persistent volume. Run one instance because owner sessions and rate limits live in process memory.
6. Route the entire existing HTTPS domain to that service, including `/`, `/soporte`, `/ayuda/*`, `/guide/*` and `/firmware/*`. Keep the origin unchanged so IndexedDB and local choices remain accessible. Forward Origin, Cookie, Set-Cookie and Range. Allow JSON requests of at least 2 MB. Preserve the app's cache and security headers. Disable proxy caching for HTML and private routes. Do not log bodies or cookies.
7. Restart the web service after setting the variables. The order of provisioning is flexible. With missing settings or failed database initialization the server logs that support is disabled, keeps the editor available and returns 404 for the console. Fix the settings or database availability and restart. A database outage during operation leaves local saves usable. No unsent gallery data is replayed later.

## Verification

- For Dokploy, set `HOST=0.0.0.0` and `PORT=8080` in the service environment. Route the domain to HTTP container port 8080. Check for `Listening on 0.0.0.0:8080` after redeploying. Loopback prevents Traefik from reaching the service.
- Look for `Gift editor on port 8080 with support panel.` in the server logs. Open `/soporte` and sign in with `PANEL_PASSWORD`. Restarting the service invalidates this session. Password rotation requires a restart.
- Activity distinguishes a deleted browser GIF from a static background (including drawings). Removing a background from the clip appears as a count on the successful save. Neither action deletes previous panel copies. Message operations, settings saves and backup imports are recorded only after a confirmed clip save. The deletion prompt currently does not disclose that the panel retains a named copy. Address this privacy gap before using the editor with other people. The editor requires a server receipt for the names and available clip-sized content before removing gallery items, device messages or unused device backgrounds. Without a receipt the originals remain in place. Temporary trial messages are local. A failed removal or missing final confirmation leaves a preliminary backup without a completed activity event. Open the linked copy from Activity. A clip-only asset may have just a name and identifier. Failed uploads are not replayed. Historical events without snapshots cannot be reconstructed.
- Use a separate test profile and dummy content. The editor requests diagnostics and gallery access on every startup, without reading or writing a local support preference. A restricted server grant still blocks uploads. Add a sample background and verify one new visit and one shared item. There is no API route to withdraw or delete; confirm instead that deleting the grant row directly in PostgreSQL removes it from the panel on refresh while the local background remains.
- Open the guide, seek in a film and check `/firmware/latest.json`. Never flash a clip as part of this deployment check.

## Local development

Use Node 22.23.2, the pinned pnpm version, and a disposable PostgreSQL database. Export the variables directly or copy `.env.example` to an untracked `.env` for local development. Runtime variables take precedence. The Docker build excludes this file. If support is disabled, check the startup log for missing or invalid settings or a PostgreSQL error code. Set production variables through the hosting service. Change `PUBLIC_ORIGIN` to `http://127.0.0.1:8080`. Local development defaults to loopback. With NODE_ENV=production or the Docker /.dockerenv marker, the default is 0.0.0.0. An explicit HOST takes precedence. For a non-Docker service behind a trusted proxy, set `HOST=0.0.0.0` and route to `PORT` (default 8080). Keep the service port private.

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm test:postgres
pnpm start
```

The PostgreSQL integration tests use a temporary Docker container on loopback, never `DATABASE_URL`. The default suite includes them when the local Docker image is available. The explicit PostgreSQL suite requires Docker and can pull `postgres:18.4-alpine3.24`. It verifies origin checks, scopes, access, session isolation, deletion and persistence across service instances.

## Operational boundaries

- The owner sees browser numbers. A public gift URL provides no proof of the visitor's identity. The console is read-only with respect to the clip. It polls every six seconds while open. Desktop [notifications](https://developer.mozilla.org/en-US/docs/Web/API/Notification/requestPermission_static) require a supported browser, explicit owner permission and an open signed-in tab. Browser background throttling can delay delivery.
- Files stay local while being opened, adjusted or canceled. The gallery suggests the file name in an editable 24-character field. Sharing sends the final gallery label and ID with the fitted 240 × 135 representation or the compressed loop. The signed-in owner can open the matching upload from Activity or the gallery. Dimensions, bytes and animation timing describe the fitted copy. Old uploads without labels retain their type-based titles. The service receives neither original files nor arbitrary browsing or keystroke records. Initial diagnosis covers visits, sections, saves, selected error categories and clip metrics. Technical event names and payloads are allowlisted.
- Records are kept indefinitely and there is no withdrawal or deletion route (`/ayuda/stop` and `/ayuda/clear` do not exist). Remove a grant and its history directly in PostgreSQL (`domi_support.grants`, cascading to `events` and `shares`). Deleting rows does not permanently disable the client. After a 401, an active browser requests library access once and verifies the new cookie. Only the rejected diagnostic event is retried. A 403 never triggers registration. The next diagnostic event rechecks permission. After a failed check or rejected retry the client waits at least 30 seconds before checking on a subsequent event. Restrict backups and set their retention separately.
- The service accepts at most 64 active browser grants, 50 GB of serialized shares per browser and 50 GB overall (50,000,000,000 bytes shared across all browsers). This is a payload quota. Provision additional space for database overhead and other records. The support gallery is temporary and independent of the browser's own gallery. Do not use it as a backup.
