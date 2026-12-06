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
SITEFILE=/etc/caddy/sites/pixel-game-wall.caddy
install -d /etc/caddy/sites
HERE="$(cd "$(dirname "$0")" && pwd)"
if [ -n "${PGW_DOMAIN:-}" ] && [ -n "${PGW_TEST_DOMAIN:-}" ] && [ -n "${PGW_TEST_HASH:-}" ]; then
  # Filled in by setup-github.sh: write our site file with the real domains.
  sed -e "s|test.pixelgamewall.example.com|$PGW_TEST_DOMAIN|" \
      -e "s|pixelgamewall.example.com|$PGW_DOMAIN|" \
      -e "s|\$2a\$14\$REPLACE_WITH_HASH|$PGW_TEST_HASH|" \
      "$HERE/pixel-game-wall.caddy" > "$SITEFILE"
  echo "Wrote $SITEFILE for $PGW_DOMAIN and $PGW_TEST_DOMAIN."
elif [ ! -f "$SITEFILE" ]; then
  cp "$HERE/pixel-game-wall.caddy" "$SITEFILE"
  echo "Added $SITEFILE. Edit the domains in it, then run this script again to load it."
fi
# Don't wire the file into Caddy until its placeholders are replaced, so a later reload by
# another app (Dovolenkomat's deploy reloads Caddy too) can never trip over it.
if grep -qE 'example\.com|REPLACE_WITH_HASH' "$SITEFILE"; then
  echo "Caddy not changed yet: put your domains and the test password hash in $SITEFILE, then run this script again."
  SKIP_CADDY=1
fi
# Import only our own file, unless the Caddyfile already imports the whole sites folder
# (Dovolenkomat adds 'import /etc/caddy/sites/dovolenkomat.caddy', so a wildcard here would load it twice).
if [ -z "${SKIP_CADDY:-}" ] && ! grep -qE '^\s*import\s+(/etc/caddy/)?sites/\*\.caddy' "$CADDYFILE" && ! grep -qF "import $SITEFILE" "$CADDYFILE"; then
  BACKUP="$CADDYFILE.bak-$(date +%Y%m%d%H%M%S)"
  cp "$CADDYFILE" "$BACKUP"
  printf '\n# Pixel Game Wall (added by pixel-game-wall setup-vps.sh)\nimport %s\n' "$SITEFILE" >> "$CADDYFILE"
  echo "Added one import line to $CADDYFILE (backup: $BACKUP)."
fi
# Reload only if the whole config is valid; otherwise put the old Caddyfile back. Other sites keep running.
if [ -n "${SKIP_CADDY:-}" ]; then
  :
elif caddy validate --config "$CADDYFILE" --adapter caddyfile >/tmp/pgw-caddy-validate.log 2>&1; then
  systemctl reload caddy && echo "Caddy reloaded with the Pixel Game Wall sites."
else
  echo "Caddy config is NOT valid, nothing reloaded:"; tail -5 /tmp/pgw-caddy-validate.log
  if [ -n "${BACKUP:-}" ]; then
    cp "$BACKUP" "$CADDYFILE" && echo "Restored the previous $CADDYFILE."
  else
    mv "$SITEFILE" "$SITEFILE.invalid" && echo "Moved our site file aside to $SITEFILE.invalid so other reloads keep working."
  fi
  exit 2
fi

# Warn if the ports we want are taken by something else.
for p in 3210 3211; do
  if ss -ltn "( sport = :$p )" | grep -q LISTEN; then
    echo "WARNING: port $p is already in use. Pick other ports (APP_PORT in GitHub and in the .caddy file)."
  fi
done

echo
echo "Done. Next:"
echo " 1. Put the GitHub Actions public key in /home/deploy/.ssh/authorized_keys"
echo " 2. Edit the domains in $SITEFILE and run this script again (it validates and reloads Caddy)"
