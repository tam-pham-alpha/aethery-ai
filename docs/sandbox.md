# Development sandbox

Use local Linux Docker with Compose v2, Bash and sha256sum. The first build
downloads dependencies. Run from the repository root.

```sh
bash infrastructure/sandbox.sh up
bash infrastructure/sandbox.sh test
bash infrastructure/sandbox.sh watch
```

- **up** builds the development image and starts Postgres and the API.
  Open the printed loopback URL on the Docker host. Use the mock ADMIN_TOKEN
  in compose.sandbox.yml for the dashboard. Use synthetic data only.
- **test** checks TypeScript and runs the full suite including PostgreSQL,
  HTTP and MCP. The integration test creates and drops its own schema.
- **watch** runs tests on changes until Ctrl+C. Restart watch to pick up
  new test files. Run test separately for type checking.
- **url** prints the address again. **logs** follows backend logs.
- **down** stops the stack and keeps its database volume. Stop watch first.
- **build** builds just the dependency image. Run up again and restart watch
  after changing npm manifests. Edit source on the host. The read-only
  mounts reflect changes directly. Node restarts on imported code changes.
  Refresh the browser for dashboard edits. The Chrome extension still uses
  the separate npm build and a disposable Chrome profile.

## Parallel tasks

Each physical checkout path and optional name selects its own project, image
tag, ports, networks and PostgreSQL volume. Use the same name on each command.

```sh
bash infrastructure/sandbox.sh up ui
bash infrastructure/sandbox.sh test ui
bash infrastructure/sandbox.sh down ui
```

Two names in one checkout see the same source edits. For independent edits,
create a second worktree from a commit that includes the sandbox files.

```sh
git worktree add -b dev/second ../aethery-second HEAD
cd ../aethery-second
bash infrastructure/sandbox.sh up
```

The image contains npm dependencies and development tools. Code comes from
the checkout. The wrapper ignores the root .env and uses mock credentials.
The DB and test runner use an internal network. The API also has a frontend
network with outbound access and a random loopback port. Keep the sandbox
private and run only trusted code. On rootless Docker, container UID 0 maps
to the invoking daemon user for access to private source files.
