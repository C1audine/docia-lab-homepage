#!/usr/bin/env bash
# Obtain a REAL Let's Encrypt certificate for the DOCIA dynamic gateway.
#
# Use this once you have a domain (e.g. docia.org) pointed at the server.
# Unlike tools/make-selfsigned-cert.sh (self-signed, browser warning), a
# Let's Encrypt certificate is trusted by every browser: no warning, the
# address bar shows the padlock, and renewal is automatic.
#
# How it works (HTTP-01 via webroot):
#   1. the dockerized nginx gateway must be RUNNING and reachable at
#      http://<domain>/:80 for /.well-known/acme-challenge/ (it serves the
#      challenge from infra/letsencrypt). First-time bootstrap: run the
#      deployment once in HTTP mode, e.g.
#        sudo ./tools/deploy-dynamic.sh --public-host <domain> --bind 0.0.0.0 --port 80
#   2. certbot proves domain control through that challenge and issues the
#      certificate into /etc/letsencrypt/live/<domain>/
#   3. this script copies it into infra/tls/ (fullchain.pem + privkey.pem)
#      and installs a renewal deploy hook that syncs fresh certificates and
#      reloads the web container without downtime
#   4. certificate renewal runs automatically via certbot.timer
#
# Requirements: Linux server (Debian/Ubuntu), root, the domain's A record
# pointing at this server (no CDN in front), and host port 80 open in the
# firewall/security group.
#
# Usage:
#   sudo ./tools/obtain-le-cert.sh --domain docia.org [--email you@example.org]
#
# Afterwards switch the gateway to TLS on the standard port:
#   sudo ./tools/deploy-dynamic.sh --public-host <domain> --bind 0.0.0.0 \
#        --tls --tls-port 443 --port 80
#   ufw allow 443/tcp && ufw allow 80/tcp
set -euo pipefail

SCRIPT_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
REPO_DIR=$(cd -- "$SCRIPT_DIR/.." && pwd)
INFRA_DIR="$REPO_DIR/infra"
DOMAIN=''
EMAIL=''
WEBROOT="$INFRA_DIR/letsencrypt"
TLS_DIR="$INFRA_DIR/tls"

usage() {
  cat <<'EOF'
Usage: ./tools/obtain-le-cert.sh [options]

Options:
  --domain NAME   Domain to issue the certificate for (required, e.g. docia.org)
  --email ADDR    Contact e-mail for Let's Encrypt (expiry notices; optional)
  --webroot PATH  ACME challenge webroot (default: infra/letsencrypt)
  --help          Show this help
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --domain) DOMAIN=${2:?--domain needs a value}; shift 2 ;;
    --email) EMAIL=${2:?--email needs a value}; shift 2 ;;
    --webroot) WEBROOT=${2:?--webroot needs a path}; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown option: $1" >&2; usage >&2; exit 2 ;;
  esac
done

if [[ -z "$DOMAIN" ]]; then
  echo "--domain is required (e.g. docia.org)." >&2
  usage >&2
  exit 2
fi

if [[ $EUID -ne 0 ]] && [[ "$(uname -s)" == "Linux" ]] && command -v sudo >/dev/null 2>&1; then
  echo "Certificate issuance requires root; re-running with sudo."
  exec sudo -E bash "$0" "$@"
fi
if [[ $EUID -ne 0 ]]; then
  echo "Run this script as root on the server." >&2
  exit 1
fi

if ! command -v certbot >/dev/null 2>&1; then
  if ! command -v apt-get >/dev/null 2>&1; then
    echo "certbot is missing and apt-get is unavailable. Install certbot and rerun." >&2
    exit 1
  fi
  echo "Installing certbot..."
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -y
  apt-get install -y certbot
fi

# DNS sanity check (warn only): the domain must resolve to this server.
if command -v getent >/dev/null 2>&1; then
  RESOLVED=$(getent ahostsv4 "$DOMAIN" 2>/dev/null | awk '{print $1}' | sort -u | tr '
' ' ' || true)
  LOCAL_IPS=$(hostname -I 2>/dev/null || true)
  PUBLIC_IP=$(curl -4 -fsS --max-time 5 https://api.ipify.org 2>/dev/null || true)
  echo "Domain $DOMAIN resolves to: ${RESOLVED:-nothing}"
  echo "This server: local=${LOCAL_IPS:-unknown} public=${PUBLIC_IP:-unknown}"
  MATCHED=0
  for ip in $RESOLVED; do
    if [[ -n "$ip" ]] && { [[ "$LOCAL_IPS" == *"$ip"* ]] || [[ "$PUBLIC_IP" == "$ip" ]]; }; then
      MATCHED=1
    fi
  done
  if [[ "$MATCHED" != "1" ]]; then
    echo "WARNING: $DOMAIN does not appear to resolve to this server." >&2
    echo "         The HTTP-01 challenge will fail unless the DNS A record points here" >&2
    echo "         (no CDN proxy in front). Continue in 10 seconds or Ctrl-C..." >&2
    sleep 10
  fi
fi

mkdir -p -- "$WEBROOT" "$TLS_DIR"

echo "Requesting certificate for $DOMAIN via webroot $WEBROOT ..."
if [[ -n "$EMAIL" ]]; then
  certbot certonly --webroot -w "$WEBROOT" -d "$DOMAIN" \
    -m "$EMAIL" --agree-tos --non-interactive --keep-until-expiring
else
  certbot certonly --webroot -w "$WEBROOT" -d "$DOMAIN" \
    --register-unsafely-without-email --agree-tos --non-interactive --keep-until-expiring
fi

LIVE_DIR="/etc/letsencrypt/live/$DOMAIN"
for f in fullchain.pem privkey.pem; do
  if [[ ! -s "$LIVE_DIR/$f" ]]; then
    echo "Expected $LIVE_DIR/$f after issuance but it is missing." >&2
    exit 1
  fi
done
install -m 0644 "$LIVE_DIR/fullchain.pem" "$TLS_DIR/fullchain.pem"
install -m 0600 "$LIVE_DIR/privkey.pem" "$TLS_DIR/privkey.pem"
echo "Installed $TLS_DIR/fullchain.pem + privkey.pem."

# Renewal deploy hook: sync renewed certificates and reload the web container.
HOOK_DIR=/etc/letsencrypt/renewal-hooks/deploy
mkdir -p -- "$HOOK_DIR"
cat > "$HOOK_DIR/docia-gateway.sh" <<HOOKEOF
#!/usr/bin/env bash
# Generated by tools/obtain-le-cert.sh for $DOMAIN.
# Runs after every successful certbot renewal: copies the fresh certificate
# into the gateway's tls directory and reloads the web container's nginx
# without downtime.
set -euo pipefail
REPO_DIR='$REPO_DIR'
ENV_FILE="$REPO_DIR/infra/.env"
SRC=${RENEWED_LINEAGE:-/etc/letsencrypt/live/$DOMAIN}
install -m 0644 "$SRC/fullchain.pem" "$REPO_DIR/infra/tls/fullchain.pem"
install -m 0600 "$SRC/privkey.pem" "$REPO_DIR/infra/tls/privkey.pem"
if command -v docker >/dev/null 2>&1 && [[ -f "$ENV_FILE" ]]; then
  docker compose --env-file "$ENV_FILE" -f "$REPO_DIR/infra/compose.poc.yaml" exec -T web nginx -s reload || \
    echo "docia-hook: web container not running; the new certificate loads on next start." >&2
fi
HOOKEOF
chmod 0755 "$HOOK_DIR/docia-gateway.sh"
echo "Installed renewal deploy hook: $HOOK_DIR/docia-gateway.sh"

if command -v systemctl >/dev/null 2>&1; then
  systemctl enable --now certbot.timer >/dev/null 2>&1 || echo "note: enable certbot.timer manually for automatic renewal." >&2
fi

if command -v openssl >/dev/null 2>&1; then
  echo "Certificate details:"
  openssl x509 -in "$TLS_DIR/fullchain.pem" -noout -subject -enddate -ext subjectAltName | sed 's/^/  /'
fi

echo
echo "Next steps - switch the gateway to TLS on the standard port:"
echo "  sudo ./tools/deploy-dynamic.sh --public-host $DOMAIN --bind 0.0.0.0 --tls --tls-port 443 --port 80"
echo "  ufw allow 443/tcp && ufw allow 80/tcp    # 80 serves the redirect + ACME renewals"
echo "Renewal is automatic (certbot.timer twice daily); manual check:"
echo "  certbot renew --dry-run && systemctl list-timers certbot"
