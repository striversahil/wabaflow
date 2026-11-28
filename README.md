# WabaFlow

A focused WhatsApp campaign console for the **official Meta WhatsApp Cloud API**. Create message templates, submit them for review, upload an Excel/CSV audience, and run bulk sends with live delivery reporting.

> Built for the official Cloud API — no QR-code automation, no WhatsApp Web session, no unofficial libraries.

## What it does

- **Template approval workflow** — write a template, preview it in a WhatsApp-style phone, submit it to Meta, and track PENDING / APPROVED / REJECTED / PAUSED / DISABLED status.
- **Excel / CSV audience import** — upload `.xlsx` or `.csv`, auto-map phone and variable columns, normalise numbers to E.164, deduplicate, and filter opt-outs.
- **Campaign builder** — choose an approved template, validate the audience, set a sending rate, then launch immediately or save as a draft.
- **Live delivery monitoring** — sent, delivered, read and failed counts with per-recipient statuses and a downloadable report.
- **Opt-out manager** — maintain a suppression list and apply it to every import automatically.
- **Meta connection settings** — encrypted token storage, webhook URL, connection test, and a mock mode for demos without credentials.

## Stack

- Next.js 16 (App Router) + React 19 + TypeScript
- Tailwind CSS v4 with hand-rolled UI primitives
- PostgreSQL 16 (`pg`, no ORM)
- Redis 7 + BullMQ for background campaign jobs
- ExcelJS, csv-parse, libphonenumber-js
- Graph API **v27.0**

## Quick start with Docker

```bash
docker compose up -d --build
```

The tunnel service reads `.env.tunnel`; it is already present here. On a fresh checkout, copy `.env.tunnel.example` and fill in the deployed Worker URL and its sync secret before starting the stack.

Open http://localhost:3005 and sign in:

```text
Email:    admin@wabaflow.app
Password: admin123
```

The compose stack starts Postgres, Redis, the Next.js app, a BullMQ worker and a self-registering Cloudflare quick tunnel. It runs in **mock mode** by default, so templates auto-approve and sends are simulated.

Open the stable public URL:

```text
https://wabaflow-proxy.connect-bui2.workers.dev
```

The `tunnel` service builds from `Dockerfile.tunnel`, starts a Quick Tunnel, and registers its rotating `trycloudflare.com` URL with the Worker proxy. The Worker stores the current backend in Workers KV, so the browser and Meta webhook keep one stable hostname.

Check the current backend:

```bash
curl -s https://wabaflow-proxy.connect-bui2.workers.dev/__wabaflow/health
```

The quick-tunnel origin still exists, but share the Worker URL instead. If the Worker returns `backend is not connected yet`, check `docker logs wabaflow-tunnel` for `Registered stable proxy backend`.

This keeps the URL stable, but the stack still depends on the Docker host being online. For 24/7 delivery, run it on an always-on machine or use a named tunnel with your own domain.

The Worker source is `cloudflare/worker.mjs`; its sync endpoint is protected by the random secret in `.env.tunnel` (gitignored, `chmod 600`). `.env.tunnel.example` documents the two required values.

Redeploy the Worker from `cloudflare/` with `npx wrangler deploy`, then set the matching secret once with `npx wrangler secret put SYNC_SECRET`. The KV namespace id lives in `cloudflare/wrangler.toml`; replace it when deploying to another Cloudflare account.

Before exposing the stack, change `SESSION_SECRET`, `ENCRYPTION_KEY` and the admin password in `docker-compose.yml` (or move them into an `.env` file).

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

The example `.env.local` points at Postgres on port **5433** and Redis on **6380**. Adjust `DATABASE_URL` and `REDIS_URL` if your services use the default ports.

Run checks:

```bash
npm run typecheck
npm test
npm run build
```

## Demo data

With `SEED_DEMO=true` the first database initialisation creates:

- an admin account (`admin@wabaflow.app` / `admin123`)
- approved marketing and utility templates
- a rejected template to demonstrate the review flow
- a draft template ready to edit
- sample campaigns in completed and paused states
- a few opted-out numbers

Set `SEED_DEMO=false` for a clean production workspace.

## Excel / CSV format

The first non-empty row is treated as the header row. Columns are auto-mapped by name, and you can adjust the mapping in the campaign wizard before validating.

| Column | Required | Notes |
| --- | --- | --- |
| `phone` (or `mobile`, `whatsapp`, `number`, `contact`) | Yes | Normalised to E.164 using the default country. |
| `var_1`, `var_2`, … | Depends on template | Values for `{{1}}`, `{{2}}`, … variables. |
| named header, e.g. `first_name` | Depends on template | Values for named variables such as `{{first_name}}`. |
| `media_url` | For media headers | Public HTTPS image/video/document URL; falls back to the template sample. |
| `opt_in` | No | `yes`, `true` or `1` marks consent. Rows explicitly marked false are excluded. |
| `external_id` | No | Stored for reference in the source row. |

Invalid rows and suppressed numbers are excluded before queuing. The wizard links to a downloadable error report.

A sample file is available at **Campaigns → New campaign → Audience → Download sample**.

## Template review flow

1. **Create** a template with header, body, footer and buttons.
2. **Submit for review** — WabaFlow calls `POST /{WABA_ID}/message_templates`.
3. Meta returns `PENDING`; the app stores the Meta template ID.
4. The `message_template_status_update` webhook updates the template to `APPROVED` or `REJECTED`.
5. Approved templates can be selected in the campaign builder.

In mock mode, pending templates are approved after a few seconds so the whole flow can be demonstrated without a Meta account.

Meta limits enforced by the builder: 1,024 body characters, 20 body variables, 60-character header/footer, 10 buttons total, 2 URL buttons, 1 phone button and 1 copy-code button.

## Going live with Meta

1. Create a **Business** app at <https://developers.facebook.com>, add the WhatsApp product, and link a WhatsApp Business Account (WABA).
2. Note the **WABA ID**, **Phone number ID** and **App ID**.
3. Create a permanent system-user token with `whatsapp_business_messaging` access.
4. Add a payment method to the WABA — the Cloud API bills per delivered message/conversation.
5. In **Settings → Connection**, switch to **Live mode**, paste the credentials, and save.
6. In Meta's webhook configuration, use:
   - Callback URL: `https://wabaflow-proxy.connect-bui2.workers.dev/api/webhook`
   - Verify token: the value shown in Settings
   - Subscriptions: `messages`, `message_template_status_update`, `phone_number_quality_update`
7. Save the **App secret** so webhook signatures can be verified.
8. Click **Test connection**, then send a campaign to your own number before messaging customers.

Tokens and app secrets are encrypted at rest with AES-256-GCM and are never returned by the API.

## Campaign lifecycle

```text
DRAFT -> QUEUED -> RUNNING -> COMPLETED
                     |  \-> PAUSED -> RUNNING
                     \----> FAILED / CANCELLED
```

Recipient statuses: `PENDING -> SENDING -> SENT -> DELIVERED -> READ`, plus `FAILED` and `SKIPPED`.

The worker claims pending rows in batches, sends the template, retries transient failures, and updates counts. Fatal Meta errors stop the campaign instead of blindly resending. Webhooks update delivery/read status on the matching `wamid`.

## API surface

| Route | Purpose |
| --- | --- |
| `POST /api/auth/login` | Create a signed session cookie |
| `GET/POST /api/templates` | List or create templates |
| `GET/PATCH/DELETE /api/templates/[id]` | Read, edit a draft, delete a draft |
| `POST /api/templates/[id]/submit` | Submit to Meta for review |
| `POST /api/templates/[id]/duplicate` | Copy a template into a draft |
| `POST /api/templates/sync` | Pull template statuses from Meta |
| `POST /api/imports` | Upload and auto-map a spreadsheet |
| `POST /api/imports/[id]/validate` | Re-validate with a custom mapping |
| `GET /api/imports/[id]/export` | Download the row error report |
| `GET/POST /api/campaigns` | List or create campaigns |
| `GET /api/campaigns/[id]` | Campaign details and paginated recipients |
| `POST /api/campaigns/[id]/action` | Start, pause, resume or cancel |
| `GET /api/campaigns/[id]/export` | Download a recipient report |
| `GET/PUT /api/settings` | Read or update workspace settings |
| `POST /api/settings/test` | Test the Meta connection |
| `GET/POST/DELETE /api/suppressions` | Manage opt-outs |
| `GET/POST /api/webhook` | Meta verification and event ingestion |
| `GET /api/health` | Database/Redis health probe |

## Project layout

```text
src/app/(app)          authenticated dashboard, templates, campaigns, audience, settings
src/app/(auth)/login    sign-in
src/app/api             route handlers
src/components          UI, template preview, builder, wizard, live monitor
src/lib                 database, auth, Meta client, import/campaign logic, worker runner
worker.ts               BullMQ worker entry point
cloudflare/             Worker reverse proxy and tunnel registration script
Dockerfile.tunnel       self-registering Cloudflare Quick Tunnel image
tests                   unit tests for payloads, phones, Excel and pricing
```

## Operational notes

- **Throughput** starts conservatively. Meta's default Cloud API throughput is 80 messages/second per number, but a slower start protects quality for cold audiences.
- **Pricing** is an estimate based on published India-default rates. Confirm current Meta pricing per market before budgeting.
- **Marketing messages** on the Cloud API are scheduled to sunset on **13 October 2027**, with `marketing_messages` as the successor endpoint. Utility and authentication templates remain unaffected.
- **Consent** is the sender's responsibility. Only message users who opted in, and honour STOP/opt-out requests promptly.
- Mock mode is for demos and testing; it never contacts Meta and does not bill anything.

## Security

- scrypt-hashed passwords, signed HMAC session cookies
- AES-256-GCM encryption for Meta access tokens and app secrets
- HMAC-SHA256 verification of inbound webhook payloads
- parameterised SQL queries throughout
- authenticated API routes and page-level session guards
- Worker sync endpoint protected by a random shared secret; only accepts `https://*.trycloudflare.com`

For production, terminate TLS at a reverse proxy, rotate secrets, restrict database/Redis access, and set a strong admin password.
