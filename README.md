# ap_flow

WhatsApp operations, handled. ap_flow is a focused WhatsApp Cloud API console for templates, bulk campaigns, audience cleaning and a real human inbox.

> Official Meta WhatsApp Cloud API only. No WhatsApp Web pairing, no QR-code automation, no unofficial libraries.

## What it does

- **Template workflow** — write a template, preview it in a WhatsApp-style phone, submit it to Meta and track PENDING / APPROVED / REJECTED / PAUSED / DISABLED status.
- **Template test sends** — send an approved template to any WhatsApp number, with live variable and media-header previews, then jump into the resulting inbox conversation.
- **Excel / CSV imports** — auto-map phone and variable columns, normalise numbers to E.164, deduplicate and filter opt-outs.
- **Campaign builder** — choose an approved template, validate the audience, set a sending rate and launch or save a draft.
- **Live delivery monitoring** — sent, delivered, read and failed counts, per-recipient status and downloadable reports.
- **Human inbox** — receive customer replies, see media placeholders, unread counts and the 24-hour service window, then take over with free-form text.
- **Inbox commands** — type /intervene, /release or /help directly in the composer. Plain text sends normally when the window is open.
- **Opt-out manager** — maintain a suppression list and apply it to every import and send.
- **Meta settings** — encrypted token storage, webhook URL, connection test and a safe mock mode for demos.

## Stack

- Next.js 16 App Router, React 19, TypeScript
- Tailwind CSS v4 with hand-rolled UI primitives
- PostgreSQL 16 through pg, no ORM
- Redis 7 and BullMQ for campaign jobs
- ExcelJS, csv-parse, libphonenumber-js
- Meta Graph API v27.0
- Cloudflare Quick Tunnel plus a small Worker reverse proxy for a stable public URL

## Quick start with Docker

```bash
docker compose up -d --build
```

The tunnel service reads `.env.tunnel`, which is gitignored. On a fresh checkout, copy `.env.tunnel.example` and fill in the deployed Worker URL and sync secret before starting the stack.

Open http://localhost:3005 and sign in:

```text
Email:    admin@apflow.app
Password: admin123
```

The stack starts Postgres, Redis, the Next.js app, a BullMQ worker and the self-registering Cloudflare tunnel. It runs in mock mode by default, so templates auto-approve and sends are simulated.

## Stable public URL

```text
https://wabaflow-proxy.connect-bui2.workers.dev
```

The tunnel container starts a Quick Tunnel and registers its rotating `trycloudflare.com` origin with the Worker. The Worker stores the current backend in Workers KV, so browsers and the Meta webhook keep one stable hostname.

Check the current backend:

```bash
curl -s https://wabaflow-proxy.connect-bui2.workers.dev/__wabaflow/health
```

If the Worker returns `backend is not connected yet`, check `docker logs wabaflow-tunnel` for `Registered stable proxy backend`. The stack still depends on the Docker host being online; use an always-on machine or a named tunnel for 24/7 delivery.

The Worker source is `cloudflare/worker.mjs`. Its sync endpoint is protected by the random secret in `.env.tunnel` (gitignored, mode 600). Redeploy from `cloudflare/` with `npx wrangler deploy`, then set the matching secret with `npx wrangler secret put SYNC_SECRET`.

The Worker path, KV namespace, container names and cookie name keep their legacy `wabaflow` identifiers for live compatibility. Visible product branding is ap_flow.

## Inbox and the 24-hour window

WhatsApp allows free-form text only for 24 hours after the customer last messaged you. ap_flow enforces this on the server:

- Window open: the composer sends plain text.
- Window closed: the API returns `409 WINDOW_CLOSED` and the UI offers an approved template instead.
- Customer opted out: the API returns `409 OPTED_OUT` and nothing is sent.

`/intervene` switches the conversation to HUMAN mode and focuses the composer. `/intervene <message>` switches mode and sends that message. `/release` returns the chat to AUTO. `/help` lists the commands. Human mode is an explicit takeover; ap_flow does not run an automatic reply bot.

## Meta setup

1. Open Settings and enter the WABA ID, phone number ID, access token and app secret. Tokens are encrypted with AES-256-GCM before storage. Use a permanent System User token; the short-lived token on Meta's API Setup page expires after 24 hours and ap_flow will ask for a fresh one.
2. Add the callback URL in the Meta app: `https://wabaflow-proxy.connect-bui2.workers.dev/api/webhook`.
3. Use the verify token shown in Settings. Existing installs keep their current token so the live webhook does not break during the brand migration.
4. Subscribe to the `messages` webhook field.
5. Send a test template, then reply from the receiving phone. The reply appears in Inbox and opens the 24-hour window.

Mock mode never contacts Meta, so test sends are labelled simulated and no message is billed.

## Local development

Prerequisites: Node.js 22+, PostgreSQL 16 and Redis 7.

```bash
cp .env.example .env.local
npm install
npm run dev
```

In a second terminal, start the campaign worker:

```bash
npm run worker
```

The example database URL uses Postgres on port 5433; adjust it for your local install. Tables and the demo workspace are created on first boot.

Useful checks:

```bash
npm test
npm run typecheck
npm run build
```

## Project layout

```text
src/app/(app)              authenticated product pages
src/app/(app)/inbox        conversation list and chat workspace
src/app/api/inbox          list, thread, read, mode, send, demo routes
src/app/api/webhook        Meta inbound and delivery-status webhook
src/components/inbox       composer, template picker, workspace
src/lib/inbox.ts           conversation and message repository
src/lib/inbox-commands.ts  /intervene, /release, /help parsing
src/lib/inbox-utils.ts     window boundary and inbound media formatting
src/lib/meta.ts            Cloud API client with mock mode
src/lib/schema.ts          PostgreSQL schema and indexes
cloudflare/worker.mjs      stable reverse proxy for the Quick Tunnel
```

## Compliance and limits

- Bulk campaigns require opt-in consent. ap_flow filters the suppression list automatically but cannot prove consent for you.
- WhatsApp template categories, quality ratings and per-conversation pricing are controlled by Meta.
- The free-form service window is strictly 24 hours from the last inbound customer message; templates are required outside it.
- Marketing messages on the Cloud API are scheduled to sunset on 13 October 2027, with `marketing_messages` as the successor endpoint. Utility and authentication templates remain unaffected.
- Mock mode is for demos and testing only.

## Security

- scrypt-hashed passwords and signed HMAC session cookies
- AES-256-GCM encryption for Meta access tokens and app secrets
- HMAC-SHA256 verification of inbound webhook payloads
- parameterised SQL queries throughout
- authenticated API routes and page-level session guards
- Worker sync endpoint protected by a random shared secret and limited to `https://*.trycloudflare.com`

Before exposing the stack, change `SESSION_SECRET`, `ENCRYPTION_KEY` and the admin password in `docker-compose.yml`, or move them into an untracked `.env` file.