#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
sha=$(git rev-parse HEAD)
out="dist/aethery-$sha"
api="aethery/api:$sha"
dbid=$(docker image inspect postgres:17-alpine --format '{{.Id}}' || {
  docker pull postgres:17-alpine >&2
  docker image inspect postgres:17-alpine --format '{{.Id}}'
})
db="aethery/postgres:17-${dbid#sha256:}"
docker tag "$dbid" "$db"
git archive "$sha" infrastructure/Dockerfile .dockerignore package.json package-lock.json packages apps/backend apps/dashboard |
  docker build -f infrastructure/Dockerfile --label "org.opencontainers.image.revision=$sha" -t "$api" -
mkdir -p dist
final=$out
out=$(mktemp -d dist/.build-XXXXXXXX)
git show "$sha:compose.release.yml" > "$out/compose.yaml"
git show "$sha:infrastructure/load.sh" > "$out/load.sh"
printf 'RELEASE_IMAGE=%s\nDB_IMAGE=%s\n' "$api" "$db" > "$out/release.env"
docker image inspect --format '{{.Id}}' "$api" "$db" > "$out/images.ids"
docker save "$api" "$db" | gzip -1 > "$out/images.tar.gz"
(cd "$out" && sha256sum images.tar.gz images.ids compose.yaml release.env load.sh > SHA256SUMS)
mv -T "$out" "$final"
echo "Transfer $final to the main Docker host"
