#!/usr/bin/env bash
# Install and configure fail2ban for the DOCIA dynamic gateway (option E).
#
# What it does on the host (Debian/Ubuntu server):
#   1. installs fail2ban when missing
#   2. installs the docia-login filter (matches failed CMS admin logins:
#      401 wrong password + 429 gateway rate limit on POST /api/users/login)
#   3. installs a jail watching infra/logs/docia-access.log (written by the
#      dockerized nginx gateway) with bans applied at the DOCKER-USER chain
#      so published container ports are actually blocked
#   4. adds weekly logrotate for the access log
#
# Bans: 5 failed logins within 10 minutes => IP banned for 1 hour.
# This complements (not replaces) the gateway rate limit and Payload's own
# account lockout (5 failures => 10 min lock).
#
# Usage:  sudo ./tools/install-fail2ban.sh
# Operate: fail2ban-client status docia-login     # jail + banned IPs
#          fail2ban-client banned                 # all bans
#          fail2ban-client set docia-login unbanip <ip>
set -euo pipefail

SCRIPT_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
REPO_DIR=$(cd -- "$SCRIPT_DIR/.." && pwd)
INFRA_DIR="$REPO_DIR/infra"
LOG_PATH="$INFRA_DIR/logs/docia-access.log"
FILTER_SRC="$INFRA_DIR/fail2ban/docia-login.conf"

if [[ $EUID -ne 0 ]] && [[ "$(uname -s)" == "Linux" ]] && command -v sudo >/dev/null 2>&1; then
  echo "fail2ban installation requires root; re-running with sudo."
  exec sudo -E bash "$0" "$@"
fi
if [[ $EUID -ne 0 ]]; then
  echo "Run this script as root on the server." >&2
  exit 1
fi

if [[ ! -f "$FILTER_SRC" ]]; then
  echo "Missing filter source: $FILTER_SRC" >&2
  exit 2
fi

if ! command -v fail2ban-client >/dev/null 2>&1; then
  if ! command -v apt-get >/dev/null 2>&1; then
    echo "fail2ban is missing and apt-get is unavailable. Install fail2ban manually and rerun." >&2
    exit 1
  fi
  echo "Installing fail2ban..."
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -y
  apt-get install -y fail2ban
fi

mkdir -p -- "$(dirname -- "$LOG_PATH")"
touch "$LOG_PATH"

# jail 的 filter 名称对应 Debian/Ubuntu fail2ban 在 filter.d 下查找的文件。
install -m 0644 "$FILTER_SRC" /etc/fail2ban/filter.d/docia-login.conf

cat > /etc/fail2ban/jail.d/docia-login.local <<JAILEOF
[docia-login]
enabled = true
filter = docia-login
logpath = $LOG_PATH
backend = auto
# 5 failed admin logins within 10 minutes => 1 hour ban
maxretry = 5
findtime = 10m
bantime = 1h
# DOCKER-USER is the only iptables chain that filters traffic to published
# docker ports; banning there actually blocks the attacker (all ports).
banaction = iptables-allports[name=docia-login, chain=DOCKER-USER]
JAILEOF

cat > /etc/logrotate.d/docia-gateway <<ROTEOF
$LOG_PATH {
    weekly
    rotate 8
    compress
    missingok
    notifempty
    copytruncate
}
ROTEOF

systemctl restart fail2ban
sleep 1

if fail2ban-client status docia-login >/dev/null 2>&1; then
  echo "Jail docia-login is active:"
  fail2ban-client status docia-login | sed 's/^/  /'
else
  echo "Jail docia-login did not start; check: fail2ban-client -d / journalctl -u fail2ban" >&2
  exit 1
fi

cat <<'EOF'

Ops commands:
  fail2ban-client status docia-login          # jail summary + banned IPs
  fail2ban-client banned                      # all current bans
  fail2ban-client set docia-login unbanip IP  # lift a ban
The jail reads infra/logs/docia-access.log (gateway access log).
EOF
