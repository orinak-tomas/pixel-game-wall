#!/usr/bin/env bash
# One-time setup of the VPS and GitHub for deploys. Run on your own computer (Linux, macOS or WSL),
# where you can already `ssh root@<vps>` and `gh` is logged in (gh auth login).
#
#   bash deploy/setup-github.sh [vps-host] [domain] [test-domain]
#   Defaults: the Dovolenkomat VPS (92.240.254.160), pixelgamewall.com and test.pixelgamewall.com
#
# What it does:
#  1. creates a deploy SSH key (~/.ssh/pixel_game_wall_github) that only GitHub Actions uses,
#  2. copies deploy/ to the VPS and runs setup-vps.sh there (keeps your other sites, see deploy/README.md),
#  3. gives the test site a random password (saved on the VPS in /etc/pixel-game-wall/test-password),
#  4. creates the GitHub environments "test" and "production" with their secrets and variables,
#  5. turns deploys on (repository variable DEPLOY_ENABLED=true).
# It asks for your Claude API key and Stripe keys; they go straight into GitHub secrets, nowhere else.
set -euo pipefail

VPS="${1:-92.240.254.160}"; DOMAIN="${2:-pixelgamewall.com}"; TEST_DOMAIN="${3:-test.$DOMAIN}"
VPS_USER="${VPS_USER:-root}"
REPO="${GITHUB_REPO:-orinak-tomas/pixel-game-wall}"
[[ -n "$VPS" && "$DOMAIN" =~ ^[a-z0-9.-]+$ && "$TEST_DOMAIN" =~ ^[a-z0-9.-]+$ ]] || { echo "Usage: bash deploy/setup-github.sh <vps-host> <domain> [test-domain]"; exit 1; }
command -v gh >/dev/null && gh auth status >/dev/null 2>&1 || { echo "Log in to GitHub first: gh auth login"; exit 1; }
HERE="$(cd "$(dirname "$0")" && pwd)"

echo "== 1/5 Deploy key"
KEY="$HOME/.ssh/pixel_game_wall_github"
[ -f "$KEY" ] || ssh-keygen -q -t ed25519 -N "" -C "github-deploy-pixel-game-wall" -f "$KEY"
PUB=$(cat "$KEY.pub")

echo "== 2/5 VPS setup on $VPS_USER@$VPS (SSH may ask for your password)"
SUDO=""; [ "$VPS_USER" = root ] || SUDO="sudo"
scp -q -o StrictHostKeyChecking=accept-new "$HERE/setup-vps.sh" "$HERE/pixel-game-wall.caddy" "$VPS_USER@$VPS:/tmp/"
# Test-site password: random, hashed with Caddy on the server.
ssh -t "$VPS_USER@$VPS" "$SUDO bash -c '
  set -e
  install -d -m 700 /etc/pixel-game-wall
  [ -f /etc/pixel-game-wall/test-password ] || (head -c 18 /dev/urandom | base64 | tr -dc A-Za-z0-9 > /etc/pixel-game-wall/test-password)
  chmod 600 /etc/pixel-game-wall/test-password
  HASH=\$(caddy hash-password --plaintext \"\$(cat /etc/pixel-game-wall/test-password)\")
  mkdir -p /tmp/pgw && mv /tmp/setup-vps.sh /tmp/pixel-game-wall.caddy /tmp/pgw/
  PGW_DOMAIN=$DOMAIN PGW_TEST_DOMAIN=$TEST_DOMAIN PGW_TEST_HASH=\"\$HASH\" bash /tmp/pgw/setup-vps.sh
  grep -qxF \"$PUB\" /home/deploy/.ssh/authorized_keys || echo \"$PUB\" >> /home/deploy/.ssh/authorized_keys
'"

echo "== 3/5 Server host key"
KNOWN=$(ssh-keyscan -H "$VPS" 2>/dev/null | grep -v '^#')
[ -n "$KNOWN" ] || { echo "Could not read the server's host key"; exit 1; }
ssh -i "$KEY" -o BatchMode=yes -o StrictHostKeyChecking=yes "deploy@$VPS" "docker version --format ok" >/dev/null \
  || { echo "The deploy key can't log in as deploy@$VPS or run docker. Check the output above."; exit 1; }

echo "== 4/5 App settings (typed values are not shown)"
read -rsp "Claude API key for the TEST site (sk-ant-...): " ANTHROPIC_TEST; echo
read -rsp "Claude API key for PRODUCTION (Enter = same as test): " ANTHROPIC_PROD; echo
ANTHROPIC_PROD="${ANTHROPIC_PROD:-$ANTHROPIC_TEST}"
read -rp  "Admin email (gets /admin): " ADMIN
read -rsp "Stripe TEST secret key for the test site (sk_test_..., Enter to skip): " STRIPE_TEST; echo
read -rsp "Stripe secret key for production (sk_test_ for now or sk_live_, Enter to skip): " STRIPE_PROD; echo
rand() { head -c 32 /dev/urandom | base64 | tr -dc A-Za-z0-9 | head -c 32; }

envfile() { # $1 url, $2 stripe key, $3 postgres password, $4 claude key
  cat <<EOT
POSTGRES_PASSWORD=$3
APP_URL=$1
ANTHROPIC_API_KEY=$4
AI_MODEL=claude-haiku-5-5
STRIPE_SECRET_KEY=$2
STRIPE_WEBHOOK_SECRET=
ADMIN_EMAILS=$ADMIN
EOT
}

echo "== 5/5 GitHub environments in $REPO"
for ENVN in test production; do
  if [ "$ENVN" = test ]; then URL="https://$TEST_DOMAIN"; PORT=3211; STRIPE="$STRIPE_TEST"; CLAUDE="$ANTHROPIC_TEST"; else URL="https://$DOMAIN"; PORT=3210; STRIPE="$STRIPE_PROD"; CLAUDE="$ANTHROPIC_PROD"; fi
  gh api -X PUT "repos/$REPO/environments/$ENVN" >/dev/null
  gh secret set SSH_HOST --env "$ENVN" --repo "$REPO" --body "$VPS"
  gh secret set SSH_USER --env "$ENVN" --repo "$REPO" --body "deploy"
  gh secret set SSH_PRIVATE_KEY --env "$ENVN" --repo "$REPO" < "$KEY"
  printf '%s\n' "$KNOWN" | gh secret set SSH_KNOWN_HOSTS --env "$ENVN" --repo "$REPO"
  # Keep an existing settings file (and its database password) if one is already there.
  if ! gh secret list --env "$ENVN" --repo "$REPO" | grep -q '^APP_ENV_FILE'; then
    envfile "$URL" "$STRIPE" "$(rand)" "$CLAUDE" | gh secret set APP_ENV_FILE --env "$ENVN" --repo "$REPO"
  else
    echo "   $ENVN: APP_ENV_FILE already exists, left unchanged"
  fi
  gh variable set APP_PORT --env "$ENVN" --repo "$REPO" --body "$PORT"
  echo "   $ENVN -> $URL (port $PORT)"
done
gh variable set DEPLOY_ENABLED --repo "$REPO" --body true

echo
echo "Done. Deploys are on:"
echo "  push to dev  -> https://$TEST_DOMAIN  (password: ssh $VPS_USER@$VPS cat /etc/pixel-game-wall/test-password, user 'ori')"
echo "  push to main -> https://$DOMAIN"
echo "First deploy now: gh workflow run ci-deploy.yml --repo $REPO --ref dev"
echo "DNS: point $DOMAIN and $TEST_DOMAIN (A records) at $VPS if you haven't yet."
