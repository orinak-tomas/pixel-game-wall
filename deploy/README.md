# Deploying to a VPS with Caddy

Two environments run side by side on one VPS, each with its own app container and Postgres database:

| Branch | GitHub environment | Folder on the VPS | Local port | Example domain |
|---|---|---|---|---|
| `dev` | `test` | `/opt/pixel-game-wall/test` | 3211 | test.pixelgamewall.example.com |
| `main` | `production` | `/opt/pixel-game-wall/prod` | 3210 | pixelgamewall.example.com |

It is made to sit next to other apps on the same VPS, such as Dovolenkomat (which runs as a Node service on port 3000 for production and usually 3100 for test): it uses its own ports (3210 and 3211), its own Docker containers and volumes, and adds one site file to your existing Caddy instead of replacing your Caddyfile.

On every push to `dev` or `main`, GitHub Actions type-checks and builds the app, builds a Docker image, pushes it to GitHub's container registry (ghcr.io, private), then logs in to the VPS over SSH and restarts that environment with the new image. The database schema is applied when the container starts. Pull requests only run the checks.

## One-time setup: the quick way

On your own computer (WSL works), where `ssh root@<vps>` works and `gh` is logged in:

```bash
bash deploy/setup-github.sh <vps-ip> <domain>          # test site becomes test.<domain>
```

It sets up the VPS (next to your other sites), gives the test site a random password (`/etc/pixel-game-wall/test-password` on the VPS, user `ori`), creates the GitHub environments `test` and `production` with all secrets and variables, and turns deploys on. It asks for your Claude API key, admin email and Stripe keys. Point the DNS of both domains at the VPS. The steps below are what it does, if you prefer to do them by hand.

## One-time setup: by hand

### 1. The VPS

Point two DNS A records at the VPS: the production domain and the test domain.

Copy the `deploy` folder to the server and run `bash deploy/setup-vps.sh` as root. On a server that already runs other apps it only adds things:

- installs Docker only if it is missing (Caddy must already be installed),
- creates a `deploy` user and `/opt/pixel-game-wall/test` and `/opt/pixel-game-wall/prod`,
- copies `pixel-game-wall.caddy` to `/etc/caddy/sites/` and appends `import /etc/caddy/sites/pixel-game-wall.caddy` to `/etc/caddy/Caddyfile` (after saving a backup), the same way Dovolenkomat adds its own site file,
- validates the whole Caddy config before reloading, and restores the old Caddyfile if it is invalid, so the other sites never go down,
- warns if ports 3210 or 3211 are taken. It does not touch the firewall.

### 2. An SSH key for GitHub Actions

On your own computer:

```bash
ssh-keygen -t ed25519 -f pgw_deploy -N "" -C "github-actions-deploy"
```

Put the contents of `pgw_deploy.pub` into `/home/deploy/.ssh/authorized_keys` on the VPS. The private key `pgw_deploy` goes into GitHub (next step).

### 3. Caddy

Edit `/etc/caddy/sites/pixel-game-wall.caddy`: replace the two domains and set the test site's password hash (`caddy hash-password`). Then run `bash deploy/setup-vps.sh` again: it validates the config and reloads Caddy without downtime for the other sites.

**Caddy in Docker:** if your Caddy runs as a container rather than on the host, `127.0.0.1:3210` points at the Caddy container itself. Either use `host.docker.internal:3210` (add `extra_hosts: ["host.docker.internal:host-gateway"]` to the Caddy service) and bind the app ports on the Docker bridge, or tell Claude and the compose file can join Caddy's Docker network instead.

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
- `APP_PORT`: `3211` for `test`, `3210` for `production` (if you change them, change the `.caddy` file too)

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
