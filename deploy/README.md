# Deploying to a VPS with Caddy

Two environments run side by side on one VPS, each with its own app container and Postgres database:

| Branch | GitHub environment | Folder on the VPS | Local port | Example domain |
|---|---|---|---|---|
| `dev` | `test` | `/opt/pixel-game-wall/test` | 3001 | test.pixelgamewall.example.com |
| `main` | `production` | `/opt/pixel-game-wall/prod` | 3000 | pixelgamewall.example.com |

Caddy runs on the VPS itself, gets HTTPS certificates automatically and forwards each domain to its local port.

On every push to `dev` or `main`, GitHub Actions type-checks and builds the app, builds a Docker image, pushes it to GitHub's container registry (ghcr.io, private), then logs in to the VPS over SSH and restarts that environment with the new image. The database schema is applied when the container starts. Pull requests only run the checks.

## One-time setup

### 1. The VPS

Any Ubuntu 24.04 VPS with 2 GB RAM is enough (for example Hetzner CX22). Point two DNS A records at its IP: the production domain and the test domain.

Copy `deploy/setup-vps.sh` to the server and run it as root. It installs Docker and Caddy, opens only ports 22, 80 and 443, and creates a `deploy` user with `/opt/pixel-game-wall/test` and `/opt/pixel-game-wall/prod`.

### 2. An SSH key for GitHub Actions

On your own computer:

```bash
ssh-keygen -t ed25519 -f pgw_deploy -N "" -C "github-actions-deploy"
```

Put the contents of `pgw_deploy.pub` into `/home/deploy/.ssh/authorized_keys` on the VPS. The private key `pgw_deploy` goes into GitHub (next step).

### 3. Caddy

Copy `deploy/Caddyfile` to `/etc/caddy/Caddyfile`, replace the two domains, and set the test site's password hash (`caddy hash-password`). Then `systemctl reload caddy`.

### 4. GitHub settings

In the repository, open Settings, then Environments, and create two environments: `test` and `production`. For `production` you can add yourself as a required reviewer if you want to approve each production deploy.

Add these to each environment:

Secrets:
- `SSH_HOST`: the VPS IP or hostname
- `SSH_USER`: `deploy`
- `SSH_PRIVATE_KEY`: the contents of `pgw_deploy`
- `SSH_KNOWN_HOSTS` (optional, safer): the output of `ssh-keyscan -H <your VPS IP>`
- `APP_ENV_FILE`: the app's settings, one per line, different for test and production:

  ```
  POSTGRES_PASSWORD=<long random letters and digits>
  APP_URL=https://pixelgamewall.example.com
  ANTHROPIC_API_KEY=sk-ant-...
  AI_MODEL=claude-haiku-5-5
  STRIPE_SECRET_KEY=sk_test_...
  STRIPE_WEBHOOK_SECRET=whsec_...
  ADMIN_EMAILS=you@example.com
  ```

  Use Stripe test keys (`sk_test_`) for `test`, and live keys only for `production` when you are ready to take real money. Keep `POSTGRES_PASSWORD` to letters and digits.

Variables:
- `APP_PORT`: `3001` for `test`, `3000` for `production`

Then, under Settings, Secrets and variables, Actions, Variables, add a repository variable `DEPLOY_ENABLED` = `true`. Until it is set, pushes only run the checks.

### 5. Stripe webhooks

In the Stripe dashboard add one webhook endpoint per environment, `https://<domain>/api/stripe/webhook`, for the events `checkout.session.completed` and `checkout.session.async_payment_succeeded`. Put each endpoint's signing secret in that environment's `STRIPE_WEBHOOK_SECRET`.

## Day to day

- Work on `dev` (or a branch merged into `dev`): every push deploys to test.
- Merge `dev` into `main` to release: that push deploys to production.
- To redeploy without a change, open Actions, "CI and deploy", "Run workflow" on the branch.
- Logs: `ssh deploy@<vps>` then `cd /opt/pixel-game-wall/prod && docker compose logs -f app`.
- Database backup: `docker compose exec db pg_dump -U wall pixelwall > backup.sql` in the environment's folder. Set up a nightly cron for production.
- Roll back: in Actions, re-run the deploy job of an earlier successful run; each image is tagged with its commit.
