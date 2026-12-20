# ShagunSaathi

**Har celebration ka apna Saathi!**  
*Gifts that matter. Things that live on.*

ShagunSaathi is a full-stack celebration planning, collaborative gifting, pre-owned marketplace, and community-powered delivery prototype built for **Winter Hacks 2026**.

Rather than treating wishlists, resale, and peer delivery as separate apps, ShagunSaathi connects the **complete celebration lifecycle** in one joyful, culturally familiar platform for weddings, birthdays, Diwali, Christmas, housewarmings, baby showers, anniversaries, graduations, and festivals.

---

## Core Features

- **Role-Aware Authentication & Profiles:** Registration, login, JWT auth, `bcryptjs` password hashing, duplicate email protection, protected routes, RBAC (`host`, `guest`, `seller`, `traveller`, `admin`), and optional local demo login.
- **Celebration Management & Privacy Controls:** Create, edit, archive, and share celebrations via unique slugs with **three visibility modes (`Public`, `Unlisted`, `Private`)** and **independent contribution access controls (`Open`, `Invited Guests Only`, `Disabled`)**.
- **Private Guest List & Invitation Verification:** Host-only guest list (individual add, bulk CSV import, formula-safe CSV export, search/filter, access & contribution tracking), shareable/revocable invitation links, native Web Share API, mobile-first guest verification gate (clearly labeled **local demo verification** — no paid SMS/email OTP), and an **Access Requests** approval/rejection workflow. Guest emails/phones are never exposed publicly.
- **Photorealistic Local Imagery:** Optimized locally stored photographs (`frontend/public/images/`) with lazy loading, fallbacks, and honest attribution in [docs/image-attribution.md](docs/image-attribution.md).
- **Collaborative Wishlists & Atomic Duplicate Prevention:** Transactional reservation workflow prevents two guests from reserving the same gift — verified with concurrent `Promise.all` tests returning strictly `[201, 409]`. Supports reservation release and expiry logic.
- **Simulated Group Contributions:** Goal progress tracking, target caps, optimistic concurrency, and `Idempotency-Key` protection. Clearly labeled **Simulated / Demo** (no real payment gateway).
- **Pre-owned & New Marketplace:** Create, search, filter, sort, upload images, reserve, mark sold (double-sell prevented), and **relist after celebrations**.
- **Wishlist-to-Marketplace Fulfilment:** Matches unfulfilled wishes with available marketplace listings and atomically marks the wish `fulfilled` and the listing `sold` in one transaction.
- **Community-Powered Delivery (Prototype Simulation):** Deterministic 0–100 route match scoring (route overlap, estimated detour km, travel date, capacity, fee), delivery requests, acceptance, and simulated 6-digit Pickup & Delivery OTP verification.
- **Event-Driven Notifications:** Generated dynamically from real reservations, contributions, sales, deliveries, and report updates.
- **Admin Control Center:** Live calculated statistics (zero hardcoded figures) and report moderation queue.

---

## Architecture & Tech Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, React Hook Form, Zod, Lucide React.
- **Backend:** Node.js 20+, TypeScript, AWS Lambda-compatible API Gateway HTTP API v2 handler, Zod, `bcryptjs`, `jsonwebtoken`, AWS SDK v3 (`@aws-sdk/client-dynamodb`, `@aws-sdk/lib-dynamodb`, `@aws-sdk/client-s3`).
- **Storage Adapters (zero logic duplication):**
  - `DATABASE_PROVIDER=local` → atomic mutex-serialized JSON store (`backend/.data/db.json`)
  - `DATABASE_PROVIDER=dynamodb` → DynamoDB single-table (`ShagunSaathiData` with GSI1/GSI2 + TTL)
  - `STORAGE_PROVIDER=local` → local file storage (`backend/.data/uploads`)
  - `STORAGE_PROVIDER=s3` → private Amazon S3 bucket
- **Infrastructure (prepared, NOT deployed):** AWS SAM template (`infrastructure/template.yaml`), `infrastructure/samconfig.toml.example`, least-privilege policy (`infrastructure/policies/deployer-policy.example.json`).

See detailed docs:
- [docs/architecture.md](docs/architecture.md)
- [docs/database-design.md](docs/database-design.md)
- [docs/api-documentation.md](docs/api-documentation.md)
- [docs/cost-review.md](docs/cost-review.md)
- [docs/demo-script.md](docs/demo-script.md)

---

## Quick Start (100% Local, ₹0 Cost)

### Prerequisites
- Node.js `>= 20`
- npm `>= 10`
- No AWS account, Docker, API keys, or paid services required!

### 1. Install Dependencies
```bash
npm run install:all
```

### 2. Optional Environment File
Copy `.env.example` to `.env` (defaults already work locally without any edits):
```bash
cp .env.example .env
```

### 3. Seed Demo Data (Explicit Command)
```bash
npm run seed
```
To reset and reseed fresh demo data:
```bash
npm --prefix backend run seed -- --reset
```

### 4. Start Frontend & Backend
```bash
npm run dev
```
- **Frontend:** http://localhost:5173
- **Backend API:** http://127.0.0.1:4000/api/health

### Demo Accounts (Password: `Shagun@2026`)
| Role | Email |
| --- | --- |
| Host | `host@shagunsaathi.demo` |
| Guest | `guest@shagunsaathi.demo` |
| Seller | `seller@shagunsaathi.demo` |
| Traveller | `traveller@shagunsaathi.demo` |
| Admin | `admin@shagunsaathi.demo` |

---

## Testing & Verification

```bash
npm test       # Runs backend integration & concurrency test suite (node:test)
npm run lint   # Runs TypeScript strict typecheck on backend & frontend
npm run build  # Compiles backend TypeScript and builds frontend Vite bundle
```

---

## AWS Deployment Status & Zero-Cost Policy

- **Deployed AWS Resources:** **None.**
- **Deployed URL:** Not deployed (local prototype only).
- **Reason:** Strict ₹0 out-of-pocket financial safety gate. The local AWS CLI session is expired, previously pointed to the root identity, `shagunsaathi-deployer` currently lacks permissions, and `SAM CLI` is not installed locally. Free Plan credits and `ap-south-1` eligibility could not be confirmed.
- All AWS serverless definitions (`infrastructure/template.yaml`) are prepared conservatively with no NAT Gateways, ALBs, RDS, EC2, or paid tracing, and the optional EventBridge schedule is disabled by default (`EnableExpirySchedule: "false"`). See [docs/cost-review.md](docs/cost-review.md).

---

## Known Limitations

- Financial contributions, marketplace purchases, and delivery fees are **simulated** (no real UPI/Razorpay/Stripe).
- Delivery matching uses seeded Indian city coordinates and simulated 6-digit OTPs; there is no real GPS tracking, KYC, custody, or courier insurance.
- Image uploads default to local filesystem storage in `backend/.data/uploads`.
- Rate limiting is in-memory per process for local/single-instance usage.

---

## Honest AI Tools Disclosure

This project was architected and implemented autonomously with the assistance of an AI coding agent (**Google Antigravity**), including TypeScript backend/frontend code generation, automated integration test creation, SAM template authoring, and documentation. All code builds, test executions, and local runtime checks were executed directly in this workspace, and no fabricated AWS deployment URLs, test results, or Git history are claimed.
