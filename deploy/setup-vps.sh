#!/usr/bin/env bash
# One-time setup on a VPS that may already run other apps behind Caddy. Run as root:
#   bash setup-vps.sh
# It only ADDS things: Docker and Caddy are installed only if missing, your existing
# Caddyfile is kept (one import line is appended, after a backup), and the firewall is not changed.
set -euo pipefail

if ! command -v docker >/dev/null 2>&1; then
  echo "Installing Docker..."
  curl -fsSL https://get.docker.com | sh
else
  echo "Docker already installed, leaving it as is."
fi
docker compose version >/dev/null 2>&1 || { echo "Docker Compose plugin missing: apt-get install docker-compose-plugin"; exit 1; }

if ! command -v caddy >/dev/null 2>&1; then
  echo "Caddy is not installed on this machine. Install it first (https://caddyserver.com/docs/install)."
  echo "If your Caddy runs inside Docker, see deploy/README.md, section 'Caddy in Docker'."
  exit 1
fi

# Deploy user that GitHub Actions logs in as (key-only), allowed to run docker.
id deploy >/dev/null 2>&1 || useradd -m -s /bin/bash deploy
usermod -aG docker deploy
install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
touch /home/deploy/.ssh/authorized_keys
chown deploy:deploy /home/deploy/.ssh/authorized_keys
chmod 600 /home/deploy/.ssh/authorized_keys
install -d -o deploy -g deploy /opt/pixel-game-wall/test /opt/pixel-game-wall/prod

# Caddy: add our site file without touching the existing sites.
CADDYFILE=/etc/caddy/Caddyfile
install -d /etc/caddy/sites
HERE="$(cd "$(dirname "$0")" && pwd)"
if [ ! -f /etc/caddy/sites/pixel-game-wall.caddy ]; then
  cp "$HERE/pixel-game-wall.caddy" /etc/caddy/sites/pixel-game-wall.caddy
  echo "Added /etc/caddy/sites/pixel-game-wall.caddy (edit the domains in it)."
fi
if ! grep -qE '^\s*import\s+/etc/caddy/sites/\*\.caddy' "$CADDYFILE"; then
  cp "$CADDYFILE" "$CADDYFILE.bak.$(date +%Y%m%d%H%M%S)"
  printf '\n# Extra sites (added by pixel-game-wall setup)\nimport /etc/caddy/sites/*.caddy\n' >> "$CADDYFILE"
  echo "Appended 'import /etc/caddy/sites/*.caddy' to $CADDYFILE (backup saved next to it)."
fi

# Warn if the ports we want are taken by something else.
for p in 3100 3101; do
  if ss -ltn "( sport = :$p )" | grep -q LISTEN; then
    echo "WARNING: port $p is already in use. Pick other ports (APP_PORT in GitHub and in the .caddy file)."
  fi
done

echo
echo "Done. Next:"
echo " 1. Put the GitHub Actions public key in /home/deploy/.ssh/authorized_keys"
echo " 2. Edit the domains in /etc/caddy/sites/pixel-game-wall.caddy"
echo " 3. caddy validate --config $CADDYFILE && systemctl reload caddy"
