# WINDELS MarketPlace Community (WMPC)

> The Enterprise Commerce Operating System — marketplace, fintech, AI, cybersecurity, governance, and everything in between.

## Quick Start

```bash
# 1. Start Postgres + Redis
docker compose up -d

# 2. Backend setup
cd backend
npm install
cp .env.example .env    # Edit with real values
npx prisma migrate dev
npm run db:seed
npm run dev             # → http://localhost:5000

# 3. Frontend setup (in a new terminal)
cd frontend
npm install
cp .env.example .env.local
npm run dev             # → http://localhost:3000
```

## Default Login

- **Email:** superadmin@windels.com
- **Password:** SuperAdmin@2024

## Architecture

| Component | Technology |
|-----------|------------|
| Frontend | Next.js 14 (App Router), React, TypeScript, Tailwind CSS |
| Backend | Node.js, Express.js, TypeScript |
| Database | PostgreSQL 15+ (Prisma ORM) |
| Auth | JWT + refresh tokens, RBAC |
| State | Redux Toolkit |
| File Storage | Amazon S3 |
| Cache/Queue | Redis |
| Nigerian Payments | Flutterwave (primary) + Paystack |

## Project Structure

```
SHOP/
├── backend/          # Express API + Prisma
├── frontend/         # Next.js App Router
├── docker-compose.yml
├── CLAUDE (1).md     # Full specification (v4.9 Enterprise)
└── SESSION_TRACKER.md
```

## Session Progress

- ✅ **Session 1** — Full-Stack Foundation (Steps 1.0–1.7)
- ✅ **Session 2** — Payments, Escrow & Wallet (Steps 6–10)
- ✅ **Session 3** — Core Platform Services (Steps 11–25): subscriptions, reviews, wishlist, affiliate, events/ticketing, notifications (BullMQ), vendor analytics, 5 payment gateways, real-time chat (Socket.io), live streaming, logistics, commission engine, fraud dashboard API, 2FA security, search + AI voice/image search
- ⬜ **Sessions 4–25** — See `SESSION_TRACKER.md`

## Session 3 Demo Logins

| Role | Email | Password |
|------|-------|----------|
| Vendor | vendor@windels.com | Vendor@2024 |
| Food vendor | foodvendor@windels.com | Vendor@2024 |
| Customer | customer@windels.com | Customer@2024 |
| Delivery | delivery@windels.com | Delivery@2024 |

> Seed includes 5 products, 3 subscription plans, an affiliate program, a demo event with tickets, 3 commission rules, and notification preferences. Requires Postgres + Redis (`docker compose up -d`) and `npm run db:seed`.

## Documentation

Full specification: `CLAUDE (1).md` (v4.9 Enterprise Edition, 290 Steps, 25 Sessions)
