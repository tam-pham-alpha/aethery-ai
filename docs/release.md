# Offline Docker release

Use Linux hosts with matching CPU architecture, Bash, Docker and Compose v2.
The builder needs Node and Postgres base images and npm access on a cold build.
The target needs OpenSSL for first setup. No registry or checkout is needed there.

## Builder

From the repository root, run the following once per Git revision. Only HEAD
is packaged. Keep the previous bundle for rollback. Move an existing output
directory aside before rebuilding the same commit.

```sh
bash infrastructure/release.sh
scp -r "dist/aethery-$(git rev-parse HEAD)" user@main:~/aethery/
```

Replace user@main and create ~/aethery on the target first. Transfer over a
trusted channel. Checksums detect corruption and do not authenticate the sender.

## Main host

In ~/aethery create the private configuration **once**, outside release folders.
Keep it with your backups. Never regenerate it against an existing database.

```bash
( set -eC
  umask 077
  for key in POSTGRES_PASSWORD ADMIN_TOKEN DEVICE_TOKEN AI_TOKEN; do
    value=$(openssl rand -hex 32)
    printf '%s=%s\n' "$key" "$value"
  done > .env
)
```

Enter the transferred aethery-<commit> directory and run the commands below
in order. Stop on any error. Keep this project name stable across upgrades
and reserve it exclusively for this stack. Keep shell variables matching
the env files unset because Compose gives the shell priority.

```bash
sha256sum -c SHA256SUMS &&
bash load.sh &&
docker compose -p aethery-main --env-file ../.env --env-file release.env -f compose.yaml up -d --no-build --pull never --wait &&
curl -fsS http://127.0.0.1:13000/health
```

The API listens on host loopback only. Set AETHERY_PORT in ../.env to
change the port and adjust the check accordingly. PostgreSQL has no published
port. Use an HTTPS reverse proxy for remote access. This is a single-user
MVP. Keep the dashboard and tokens private.

Before upgrading, back up PostgreSQL. To roll back, repeat the main host
load and start commands in the previous trusted directory with the same
.env and project name. This reuses aethery-main_data and does not revert
database changes. Check schema and PostgreSQL compatibility before rollback.
Never run down -v on a deployment you intend to keep.
