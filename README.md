# Pixel Game Wall

A shared wall of 1000×1000 pixels where every plot is a playable mini-game. People buy pixels with credits, describe a game in plain words, and Claude builds it. Anyone can click a plot to play.

This is the MVP from the concept doc: buy a plot, create a game with AI, publish, play, versions and rollback, reports and admin takedown. Idea proposals and donations come later.

## How credits work

- Credit packages via Stripe Checkout: 5, 10, 20 or 50 EUR, 1 EUR = 1 credit (`lib/config.ts`).
- 1 credit = 1 pixel, or 3 AI turns. Balances are stored in units (1 credit = 3 units) so a turn is a whole number.
- A failed AI turn is refunded. Every AI call's real token use is logged in `ai_turns` and summed on `/admin`.
- Credits are not refundable or cashable and only work on this site (see the concept doc: this keeps them out of e-money rules).

## Run it locally

Needs Node 22+ and Postgres.

```bash
npm install
cp .env.example .env          # then fill it in (see below)
createdb pixelwall            # or any Postgres database; set DATABASE_URL
npm run db:migrate
npm run dev                   # http://localhost:3000
```

To try everything without any keys, set `DEV_FREE_CREDITS=1` (adds a "20 free credits" button on /credits) and `AI_FAKE=1` (the AI returns a demo game). Both are ignored in production.

### Claude API

Set `ANTHROPIC_API_KEY` (from console.anthropic.com), or on your own machine run `ant auth login` instead. `AI_MODEL` picks the generation model:

- `claude-haiku-5-5` (default): about 0.01 EUR per turn, so 3 turns per credit leaves a wide margin. Check that its games are good enough.
- `claude-sonnet-5-5`: about 0.10 to 0.20 EUR per turn; the model the concept doc's 3-turns-per-credit pricing was based on.
- `claude-opus-5-5`: best games, but about 0.20 to 0.40 EUR per turn, so 3 turns per credit loses money.

`AI_MAX_TOKENS` caps one turn's output (default 20000). The publish safety check uses `AI_MODERATION_MODEL` (default `claude-haiku-5-5`).

### Stripe (test mode)

1. In the Stripe dashboard, switch to test mode and copy the secret key (`sk_test_...`) into `STRIPE_SECRET_KEY`.
2. For local webhooks: `stripe listen --forward-to localhost:3000/api/stripe/webhook`, and put the printed `whsec_...` into `STRIPE_WEBHOOK_SECRET`. In production, add a webhook endpoint for `checkout.session.completed` and `checkout.session.async_payment_succeeded` pointing at `https://<your-site>/api/stripe/webhook`.
3. Pay with test card `4242 4242 4242 4242`. Credits are added when you return from Checkout and again (idempotently) by the webhook.

### Admin

Put your email in `ADMIN_EMAILS` to get `/admin`: open reports, take games down or restore them, payments total and AI token use for the last 30 days.

## Deploy

A VPS with Docker and Caddy, deployed by GitHub Actions: `dev` goes to test, `main` goes to production. Setup steps are in [deploy/README.md](deploy/README.md).

## How it is built

| Part | Where |
|---|---|
| Wall (canvas, zoom, pan, pick pixels) | `app/components/Wall.tsx` |
| Plot purchase (locks the table so pixels never overlap) | `app/api/plots/route.ts` |
| AI chat turn, refund on failure | `app/api/plots/[id]/chat/route.ts`, `lib/ai.ts` |
| Publish: static checks + AI safety check, then version n+1 | `app/api/plots/[id]/publish/route.ts` |
| Rollback: live version is a pointer | `app/api/plots/[id]/rollback/route.ts` |
| Game host | `app/game/[id]/route.ts` |
| Stripe Checkout and webhook | `app/api/credits/checkout`, `app/api/stripe/webhook`, `lib/stripe.ts` |
| Schema | `lib/schema.sql` |

### Game sandbox

Games are AI-written code, so they always run in `<iframe sandbox="allow-scripts">` without `allow-same-origin`. That gives them an opaque origin: they cannot read the site's cookies or storage, even though they are served from the same domain. The game route also sends a strict Content-Security-Policy (no network at all, `sandbox allow-scripts`), and the editor preview injects the same policy as a meta tag. Before launch, consider serving `/game/*` from a separate domain as a second layer.

## Not in the MVP yet

- Idea proposals (accept / deny / ask for more) and donations in credits.
- Game thumbnails on the wall (plots show their chosen colour and title).
- Email verification and password reset.
- Rate limiting on sign-up and reports.
- Terms of service, VAT check with an accountant, DSA contact page.
