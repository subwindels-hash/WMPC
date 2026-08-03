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
- ⬜ **Session 2** — Payments, Escrow & Wallet
- ⬜ **Sessions 3–25** — See `SESSION_TRACKER.md`

## Documentation

Full specification: `CLAUDE (1).md` (v4.9 Enterprise Edition, 290 Steps, 25 Sessions)
