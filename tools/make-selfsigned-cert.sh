#!/usr/bin/env bash
# Generates a self-signed TLS certificate for the docia dynamic gateway.
#
# Use when the deployment has no domain (IP-only access) or as a temporary
# staging certificate. Browsers will show a warning that must be accepted
# once per client; encryption still protects credentials and session cookies
# from passive interception. For a real domain use Let's Encrypt/certbot
# certificates instead and point --tls-dir at them.
#
# Usage:
#   sudo ./tools/make-selfsigned-cert.sh --ip 203.0.113.10 [--ip 10.0.0.5] \
#        [--domain www.example.edu] [--dir infra/tls] [--days 825]
#
# Output: <dir>/fullchain.pem and <dir>/privkey.pem (chmod 600).
# The directory is gitignored; never commit certificates or private keys.
set -euo pipefail

SCRIPT_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
REPO_DIR=$(cd -- "$SCRIPT_DIR/.." && pwd)

DAYS=825
CERT_DIR="$REPO_DIR/infra/tls"
IPS=()
DOMAINS=()

usage() {
  cat <<'EOF'
Usage: ./tools/make-selfsigned-cert.sh [options]

Options:
  --ip IP          Public or private IP to include in subjectAltName (repeatable)
  --domain NAME    DNS name to include in subjectAltName (repeatable)
  --dir PATH       Output directory (default: infra/tls)
  --days N         Validity in days (default: 825)
  --help           Show this help
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --ip) IPS+=("${2:?--ip needs a value}"); shift 2 ;;
    --domain) DOMAINS+=("${2:?--domain needs a value}"); shift 2 ;;
    --dir) CERT_DIR=${2:?--dir needs a path}; shift 2 ;;
    --days) DAYS=${2:?--days needs a value}; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown option: $1" >&2; usage >&2; exit 2 ;;
  esac
done

if ! command -v openssl >/dev/null 2>&1; then
  echo "openssl is required. Install it and retry." >&2
  exit 1
fi

SAN_ENTRIES=()
if [[ ${#IPS[@]} -gt 0 ]]; then
  for ip in "${IPS[@]}"; do
    SAN_ENTRIES+=("IP:$ip")
    CN=${CN:-$ip}
  done
fi
if [[ ${#DOMAINS[@]} -gt 0 ]]; then
  for domain in "${DOMAINS[@]}"; do
    SAN_ENTRIES+=("DNS:$domain")
    CN=${CN:-$domain}
  done
fi
if [[ ${#SAN_ENTRIES[@]} -eq 0 ]]; then
  echo "Nothing to put into subjectAltName. Pass --ip <ip> and/or --domain <name>." >&2
  exit 2
fi
CN=${CN:-docia-staging}
SAN=$(IFS=,; echo "${SAN_ENTRIES[*]}")

mkdir -p -- "$CERT_DIR"
umask 077
PRIVKEY="$CERT_DIR/privkey.pem"
FULLCHAIN="$CERT_DIR/fullchain.pem"

openssl req -x509 -newkey rsa:2048 -nodes -days "$DAYS" \
  -keyout "$PRIVKEY" -out "$FULLCHAIN" \
  -subj "/CN=$CN" \
  -addext "subjectAltName=$SAN" \
  -addext "basicConstraints=critical,CA:FALSE" \
  -addext "keyUsage=digitalSignature,keyEncipherment" \
  -addext "extendedKeyUsage=serverAuth" >/dev/null 2>&1

chmod 600 "$PRIVKEY" "$FULLCHAIN"

echo "Wrote $FULLCHAIN and $PRIVKEY (valid ${DAYS} days, SAN: $SAN)."
echo "Enable TLS on the deployment with:"
echo "  sudo ./tools/deploy-dynamic.sh --public-host <host> --bind 0.0.0.0 --tls --tls-dir $CERT_DIR"
echo "Browsers will warn about the self-signed certificate; accept it once per client,"
echo "or replace these files with real certificates when a domain is available."
