#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
name=${2:-dev}
[[ $name =~ ^[a-z0-9][a-z0-9-]{0,31}$ ]] || { echo "Invalid sandbox name" >&2; exit 2; }
key=$(pwd -P | sha256sum | cut -c1-12)
project="aethery-sb-$key-$name"
export SB_USER="$(id -u):$(id -g)"
if [[ $(docker info --format '{{json .SecurityOptions}}') == *rootless* ]]; then
  export SB_USER=0:0
fi
unset COMPOSE_FILE COMPOSE_PROFILES COMPOSE_ENV_FILES
dc=(docker compose --env-file /dev/null -p "$project" -f compose.sandbox.yml)
url() { echo "http://$("${dc[@]}" port dev 3000)"; }
case ${1:-} in
  build) "${dc[@]}" build dev ;;
  up) "${dc[@]}" up -d --build --wait dev && url ;;
  url) url ;;
  logs) "${dc[@]}" logs -f dev ;;
  test) "${dc[@]}" run --rm tests ;;
  watch) "${dc[@]}" run --rm tests sh -c 'exec node --import tsx --test --watch tests/*.test.ts' ;;
  down) "${dc[@]}" down ;;
  *) echo "Usage: $0 {build|up|url|logs|test|watch|down} [name]" >&2; exit 2 ;;
esac
