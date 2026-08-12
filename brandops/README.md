# BrandOps

**Automated Sales & Marketing department for one business** (Phase 1 MVP).

Generate brand posts + images, schedule forever (DB-driven), publish to Instagram, auto-handle comments/DMs, alert the owner only for hot leads, and email a lead digest — designed for a **$0 infra stack**.

## Architecture

```text
Browser (Dashboard)
    ↓
Next.js 15 (Cloudflare Workers/Pages via OpenNext)
    ├── Auth (Auth.js credentials — single owner)
    ├── CRUD APIs
    ├── Meta OAuth + webhooks
    └── Inngest serve (/api/inngest)
            ↓
        Inngest functions
            ├── schedule.tick
            ├── post.generate
            ├── post.publish
            ├── inbox.ingest
            ├── agent.triage_reply
            └── report.send
            ↓
        Neon Postgres (Drizzle)
        Groq · Workers AI · Meta · Telegram · Resend
```

**Critical rule:** Forever scheduling = `schedules.next_run_at` rows + frequent tick. Never `sleepUntil` for months (Inngest Hobby sleep max 7 days).

Cloudflare Cron (wake only, ≤5 free) → `POST /api/cron/tick` → emits `schedule/tick`.

## Stack

| Layer | Choice |
|---|---|
| App | Next.js 15 App Router + TypeScript |
| Host | Cloudflare (OpenNext) |
| DB | Neon Postgres + Drizzle |
| Jobs | Inngest Hobby |
| LLM | Groq (`llama-3.3-70b-versatile`) |
| Images | Cloudflare Workers AI (Flux) |
| Social | Meta Graph / Instagram |
| Alerts | Telegram Bot API |
| Email | Resend |

## Local setup

### 1. Install

```bash
cd brandops
cp .env.example .env
npm install
```

### 2. Neon

1. Create a free Neon project → copy `DATABASE_URL`
2. Set `ENCRYPTION_KEY` (32 bytes hex or any passphrase hashed to SHA-256)
3. Set `NEXTAUTH_SECRET` (random string)
4. Apply schema:

```bash
npm run db:push
# or: npm run db:migrate
```

### 3. Run app + Inngest

```bash
npm run dev
# separate terminal:
npm run inngest:dev
```

Open http://localhost:3000 — **Create owner** (first signup only), then `/onboarding`.

### 4. Groq

Create an API key at [console.groq.com](https://console.groq.com) → `GROQ_API_KEY`.

### 5. Cloudflare Workers AI

1. Cloudflare account → Workers AI
2. API token with Workers AI permissions
3. Set `CLOUDFLARE_ACCOUNT_ID` + `CLOUDFLARE_API_TOKEN`

Generated images are served from `/api/media/:id` (ephemeral `/tmp` store). For production, swap to R2 so Instagram can fetch a stable public HTTPS URL.

### 6. Meta / Instagram checklist

1. Meta Developer App (**Business** type)
2. Instagram **professional** (Business/Creator) account linked to a **Facebook Page**
3. Add Instagram Graph + Facebook Login products
4. Set OAuth redirect: `{APP_URL}/api/meta/oauth/callback`
5. Set webhook callback: `{APP_URL}/api/webhooks/meta` with `META_WEBHOOK_VERIFY_TOKEN`
6. Fill `META_APP_ID`, `META_APP_SECRET`, `META_REDIRECT_URI`
7. In Settings → **Connect Instagram**
8. Development mode is OK for the owner’s own accounts; App Review required before other businesses

**Phase 1a:** Instagram publish  
**Phase 1b:** Same post can also target Facebook Page (`platforms` includes `facebook`)

### 7. Telegram chat ID

1. Create a bot with [@BotFather](https://t.me/BotFather) → `TELEGRAM_BOT_TOKEN`
2. Message the bot from your account
3. Open `https://api.telegram.org/bot<token>/getUpdates`
4. Copy `message.chat.id` → Settings → Telegram chat ID

### 8. Resend

1. Create API key → `RESEND_API_KEY`
2. Set `REPORT_FROM_EMAIL` (use Resend onboarding domain for tests)

## Useful endpoints

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/posts/:id/generate` | JIT caption + image |
| POST | `/api/posts/:id/publish` | Queue IG publish |
| POST | `/api/cron/tick` | CF cron wake → schedule + reports |
| POST | `/api/webhooks/meta` | Inbox ingest |
| POST | `/api/dev/simulate-inbox` | Test triage without Meta (non-prod) |
| POST | `/api/dev/send-report` | Force digest email (non-prod) |

## Free-tier limits (design constraints)

| Service | Limit |
|---|---|
| Inngest Hobby | 50k executions/mo; sleep ≤ 7 days |
| Cloudflare Workers Free | 100k req/day; 10ms CPU; 5 crons |
| Workers AI | ~10k Neurons/day |
| Instagram publish | ≤ 100 API publishes / 24h |
| Resend | 100 emails/day |
| Neon Free | 0.5 GB; 100 CU-hrs/mo |

**v1 capacity target:** 1 business, ≤ 3 posts/day, IG only, ~50 inbox events/day, 1 digest/day.

## Deploy (Cloudflare)

```bash
npm run deploy
```

Configure secrets with Wrangler / Cloudflare dashboard. Point a Cron Trigger at `/api/cron/tick` every 1–5 minutes (Authorization: `Bearer $CRON_SECRET` if set).

If OpenNext friction blocks you, the app remains standard Next.js — any Node host works for development; production intent stays Cloudflare for commercial-friendly free tier.

## Agent policy

**Auto-reply allowed:** FAQ, pricing in brand kit, hours, links, spam dismissal, soft nurture.

**Never auto-commit:** discounts not in brand kit, legal claims, refunds, custom contracts, `purchase_ready`.

**Hot lead:** asks to buy/book/pay/invoice, budget + intent, demo/call with purchase language → Telegram immediately; conversation `pending_human`.

## What is intentionally not included

- Video generation
- X / Twitter posting
- WhatsApp marketing / SMS
- Multi-brand / multi-user / roles
- Billing / Stripe
- Public marketing landing page for BrandOps itself
- Native mobile apps
- Full CRM / ads boosting
- ChatGPT Plus as a production API

## Acceptance checklist

1. Sign up / log in  
2. Save brand kit  
3. Connect Instagram  
4. Create brief → generate caption + image  
5. Schedule for ~10 minutes later → tick generates/publishes  
6. Recurring schedule → next runs advance  
7. Test comment (webhook or `/api/dev/simulate-inbox`) → reply or escalate  
8. Hot-lead message → Telegram ~1 minute  
9. `/api/dev/send-report` → Resend email  
10. Failed publish → `failed` + Telegram  

## Risks

| Risk | Mitigation |
|---|---|
| Meta App Review delay | Own accounts in dev mode first |
| IG API policy changes | `SocialPublisher` interface |
| AI quota exhaustion | Queue + backoff; degrade to draft + alert |
| Neon cold starts | Acceptable; warmed by tick job |
| OpenNext friction | Document Node fallback; keep TS/Next |
