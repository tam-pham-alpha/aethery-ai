#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
sha256sum -c SHA256SUMS
mapfile -t refs < <(cut -d= -f2 release.env)
docker load -i images.tar.gz
docker image inspect --format '{{.Id}}' "${refs[@]}" | diff -u images.ids -
echo "Verified both image IDs"
