#!/usr/bin/env bash
# Convenience entry point for the isolated dynamic deployment.
set -euo pipefail
REPO_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
exec "$REPO_DIR/infra/scripts/deploy-dynamic.sh" "$@"
