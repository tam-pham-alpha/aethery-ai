# Aethery

**Your memory. Your context. Any AI.**

A single-user personal context engine for Chrome visits. Choose your own server, preview locally, and authorize a read-only MCP client to find relevant links. A visit does not prove that you read a page.

**Experimental local MVP.** Use a fresh Chrome profile with synthetic data. The backend supports one device, one admin and one AI credential. Direct hosted ChatGPT pairing, OAuth, multi-user accounts and a managed service are outside this build. License selection is pending.

## Run locally

Use Node.js 22.22+, npm 10 and Docker Compose v2 or later. From the repository root:

```sh
npm ci
npm run build
npm run setup
docker compose up --build --wait
```

- Setup creates a private, ignored `.env` once. Keep it out of chat and source control. Keep the original database password for an existing volume.
- Open [the dashboard](http://127.0.0.1:3000) on the Docker host. Unlock with ADMIN_TOKEN. Manage retention, access, searches, deletions and the latest 50 tool calls. Lock when done.
- In a **disposable Chrome 115+ profile**, load `apps/extension/dist` as an unpacked extension in developer mode. Visit a few example.org pages. Open Aethery, then Settings (top right). Choose Custom server, enter `http://127.0.0.1:3000` and DEVICE_TOKEN. Under Import & privacy, set Only include to `example.org`. Choose Done, preview, inspect the destination and explicitly opt in. Click Sync now or wait for the next alarm.
- For an MCP client supporting Streamable HTTP and custom headers, use `http://127.0.0.1:3000/mcp` and an Authorization header with `Bearer <AI_TOKEN>`. The AI token is separate from the device and admin credentials. Try asking which example.org links you visited this week.
- Stop with `docker compose down`. Data remains in the named PostgreSQL volume.

The address above only works on the same machine. For a remote installation use a trusted HTTPS reverse proxy and private network. Keep admin access private. Do not publish the development stack directly. A remote AI provider cannot reach your loopback address.

## Verify

```sh
npm test
npm run build
```

The PostgreSQL integration test skips unless TEST_DATABASE_URL points to a **disposable test database** with schema creation rights. It creates and drops a unique schema. Run it with the variable set to exercise Fastify and the official MCP client over loopback. No live browsing history or provider account is needed.

For native development set DATABASE_URL, ADMIN_TOKEN, AI_TOKEN and DEVICE_TOKEN in the process environment and run `npm start`. The default bind address is 127.0.0.1:3000. Startup creates missing tables and applies retention. Use a dedicated empty database.

## Project notes

- [Implementation, privacy boundaries and manual checks](docs/operations.md)
- [Design notes](docs/design.md)
- [Original proposal](docs/original-brief.txt)

### Transfer to another Docker host

Run `bash infrastructure/release.sh` to package the committed backend, dashboard,
MCP and PostgreSQL for offline use. See [release instructions](docs/release.md).
Chrome installs the extension separately.

### Live development sandbox

Run `bash infrastructure/sandbox.sh up` and, in another terminal,
`bash infrastructure/sandbox.sh watch`. Edit files on the host.
See [sandbox instructions](docs/sandbox.md) for parallel worktrees and tests.
