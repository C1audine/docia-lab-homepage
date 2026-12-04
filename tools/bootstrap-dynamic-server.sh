#!/usr/bin/env bash
# From-zero Linux server bootstrap. Intended to be run as root (or with sudo):
#
#   curl -fsSL https://raw.githubusercontent.com/C1audine/docia-lab-homepage/main/tools/bootstrap-dynamic-server.sh \
#     -o /tmp/docia-bootstrap.sh
#   sudo bash /tmp/docia-bootstrap.sh --public-host <server-ip-or-domain>
#
# It installs git, clones/updates the repository at /opt/docia-site, then hands
# over to tools/deploy-dynamic.sh, which installs Docker Engine + Compose when
# needed and performs the complete deployment.
set -euo pipefail

REPO_URL=${DOCIA_REPO_URL:-https://github.com/C1audine/docia-lab-homepage.git}
REF=${DOCIA_REF:-main}
INSTALL_DIR=${DOCIA_INSTALL_DIR:-/opt/docia-site}

if [[ $EUID -ne 0 ]]; then
  echo "Run this bootstrap as root: sudo bash $0 $*" >&2
  exit 1
fi

if ! command -v git >/dev/null 2>&1; then
  if ! command -v apt-get >/dev/null 2>&1; then
    echo "git is missing and apt-get is unavailable. Install git and retry." >&2
    exit 1
  fi
  apt-get update -y
  DEBIAN_FRONTEND=noninteractive apt-get install -y ca-certificates git
fi

if [[ -d "$INSTALL_DIR/.git" ]]; then
  echo "Updating repository in $INSTALL_DIR..."
  git -C "$INSTALL_DIR" fetch --depth=1 origin "$REF"
  git -C "$INSTALL_DIR" checkout "$REF"
  git -C "$INSTALL_DIR" pull --ff-only origin "$REF"
elif [[ -e "$INSTALL_DIR" ]]; then
  echo "$INSTALL_DIR exists but is not a Git checkout; refusing to overwrite it." >&2
  exit 2
else
  echo "Cloning $REPO_URL ($REF) into $INSTALL_DIR..."
  mkdir -p -- "$(dirname -- "$INSTALL_DIR")"
  git clone --depth=1 --branch "$REF" "$REPO_URL" "$INSTALL_DIR"
fi

chmod 755 "$INSTALL_DIR/tools/deploy-dynamic.sh" "$INSTALL_DIR/infra/scripts/deploy-dynamic.sh"
exec "$INSTALL_DIR/tools/deploy-dynamic.sh" "$@"
