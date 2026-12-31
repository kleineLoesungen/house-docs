#!/usr/bin/env bash
# Starts the image with the compose file for the NAS and checks reading, saving and protection.
# Usage: scripts/smoke-test.sh <image>
set -euo pipefail

export IMAGE="$1"
export HOUSE_HOST=house.test PROXY_NETWORK=house-docs-smoke-test
PUID="$(id -u)" PGID="$(id -g)" HOUSE_DIR="$(mktemp -d)"
export PUID PGID HOUSE_DIR
compose=(docker compose --project-name house-docs-smoke-test --file deploy/nas/compose.yml)

cleanup() {
  "${compose[@]}" logs || true
  "${compose[@]}" down || true
  docker network rm "$PROXY_NETWORK" || true
}
trap cleanup EXIT

cp -r examples/demo-house/. "$HOUSE_DIR"
docker network create "$PROXY_NETWORK"
"${compose[@]}" up --detach --wait --wait-timeout 60

# Runs inside the network, like Caddy does. The image has no curl, but Node.
docker run --rm --interactive --network "$PROXY_NETWORK" --entrypoint node "$IMAGE" \
  --input-type=module - < scripts/smoke-test-client.mjs

grep --quiet "Smoke-Test" "$HOUSE_DIR/design/hall.yaml"
if "${compose[@]}" exec -T house-docs sh -c 'echo x > /house/floors/test.yaml' 2> /dev/null; then
  echo "Floor plans must not be writable" >&2
  exit 1
fi
echo "Smoke test passed"
