# BrandOps

Automated **Sales & Marketing department** for one business (Phase 1).

Generate brand posts + images, schedule forever (DB-driven), publish to Instagram, auto-handle comments/DMs, alert the owner only for hot leads, and email a lead digest — on a **$0 infra stack**.

## Architecture

```text
Browser (Dashboard)
    ↓
Next.js 15 (Cloudflare Workers/Pages via OpenNext)
    ├── Auth (email + password JWT cookie)
    ├── CRUD APIs
    ├── Meta OAuth + webhooks
    └── Inngest serve endpoint
            ↓
        Inngest functions
            ├── schedule.tick      (cron / CF wake)
            ├── post.generate     (Groq + Workers AI)
            ├── post.publish      (Meta Graph IG)
            ├── inbox.ingest
            ├── agent.triage_reply
            └── report.send       (Resend)
            ↓
        Neon Postgres (Drizzle)
```

**Critical rule:** forever scheduling = `schedules.next_run_at` rows + frequent tick. Never `sleepUntil` for months (Inngest Hobby sleep max 7 days).

## Stack

| Layer | Choice |
|---|---|
| App | Next.js 15 App Router + TypeScript |
| Host | Cloudflare (OpenNext) |
| DB | Neon Postgres + Drizzle |
| Jobs | Inngest Hobby |
| LLM | Groq |
| Images | Cloudflare Workers AI (Flux) |
| Social | Meta Graph / Instagram |
| Alerts | Telegram Bot API |
| Email | Resend |

## Local setup

### 1. Install

```bash
npm install
cp .env.example .env.local
```

### 2. Neon

1. Create a free project at [neon.tech](https://neon.tech)
2. Copy the connection string into `DATABASE_URL`
3. Push schema:

```bash
npm run db:push
# or
npm run db:generate && npm run db:migrate
```

### 3. Secrets

Fill `.env.local`:

- `NEXTAUTH_SECRET` — long random string
- `ENCRYPTION_KEY` — passphrase or 64-char hex (AES-GCM for Meta tokens)
- `GROQ_API_KEY` — [console.groq.com](https://console.groq.com)
- `CLOUDFLARE_ACCOUNT_ID` + `CLOUDFLARE_API_TOKEN` — Workers AI permission
- `META_*` — see Meta checklist below
- `TELEGRAM_BOT_TOKEN` — from [@BotFather](https://t.me/BotFather)
- `RESEND_API_KEY` + `REPORT_FROM_EMAIL`
- `APP_URL=http://localhost:3000`

### 4. Run

```bash
# terminal 1
npm run dev

# terminal 2 — Inngest dev server
npm run inngest:dev
```

Open [http://localhost:3000/login](http://localhost:3000/login). Register the **single owner** account, complete onboarding.

### 5. Cloudflare Cron wake (production)

Point a CF Cron Trigger (or external ping) at:

`POST /api/cron/tick`  
Header: `Authorization: Bearer $CRON_SECRET`

This only emits `schedule/tick` — keep Worker CPU tiny.

## How to get Telegram `chat_id`

1. Create a bot with BotFather → copy token into `TELEGRAM_BOT_TOKEN`
2. Message your bot once
3. Open `https://api.telegram.org/bot<TOKEN>/getUpdates`
4. Copy `message.chat.id` into Settings → Telegram chat ID

## Meta: Business IG + Page linking checklist

1. Meta Developer App (**Business** type)
2. Instagram **professional** (Business/Creator) account
3. Facebook Page owned/admin’d by the same BM/user
4. Link IG ↔ Page (IG Settings → Linked accounts / Meta Business Suite)
5. Add Facebook Login + Instagram Graph products
6. Set OAuth redirect to `$APP_URL/api/meta/oauth/callback`
7. Subscribe webhooks to `$APP_URL/api/webhooks/meta` with `META_WEBHOOK_VERIFY_TOKEN`
8. In BrandOps Settings → **Connect Instagram**

Development mode works for the owner’s own accounts. **App Review** is required before other businesses.

Permissions typically needed: content publish, comments, messaging-related scopes, pages list/engagement.

## Agent policy (implemented)

**Auto-reply allowed:** FAQ, pricing already in brand kit, hours, links, spam dismissal, soft nurture.

**Never auto-commit:** discounts not in kit, legal claims, refunds, custom contracts, `purchase_ready`.

**Hot lead → Telegram immediately**, conversation `pending_human`, no auto-close.

## Known free-tier limits

| Service | Limit respected in design |
|---|---|
| Inngest Hobby | 50k executions/mo; sleep ≤ 7 days → DB schedules |
| CF Workers Free | 100k req/day; 10ms CPU; 5 crons → wake only |
| Workers AI | ~10k Neurons/day |
| Groq | model RPD limits |
| Instagram | ≤ 100 publishes / rolling 24h (surfaced on dashboard) |
| Resend | 100 emails/day |
| Neon Free | 0.5 GB; 100 CU-hrs/mo |

**v1 capacity target:** 1 business, ≤ 3 posts/day, IG only, ~50 inbox events/day, 1 digest/day.

## What is intentionally not included

- Video generation
- X / Twitter posting
- WhatsApp marketing / SMS
- Multi-brand / multi-user / roles
- Billing / Stripe
- Public product marketing landing page
- Native mobile apps
- Full CRM pipelines
- Deep analytics / auto-boost ads

Phase 1b (same post → Facebook Page) can reuse `SocialPublisher`.

## Deploy (Cloudflare)

```bash
npm run cf:build
npm run cf:deploy
```

Configure the same env vars in the Worker/Pages dashboard. Register the Inngest app URL: `$APP_URL/api/inngest`.

## Acceptance smoke path

1. Sign up / log in  
2. Save brand kit  
3. Connect Instagram  
4. Create brief → Generate caption + image  
5. Schedule ~10 minutes out → tick generates/publishes  
6. Create recurring schedule → `next_run_at` advances  
7. Inbox → Simulate FAQ / hot lead  
8. Hot lead → Telegram within ~1 minute  
9. Settings → Send report now  
10. Failed publish → `failed` + Telegram  

## License

Private MVP — all rights reserved by the owner.
