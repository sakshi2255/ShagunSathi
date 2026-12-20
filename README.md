# ShagunSaathi 🎊

**Har celebration ka apna Saathi!**  
*Gifts that matter. Things that live on.*

ShagunSaathi is a full-stack celebration planning, collaborative gifting, pre-owned marketplace, and community-powered delivery prototype built for **Winter Hacks 2026**.

Rather than treating wishlists, resale, and peer delivery as separate applications, ShagunSaathi connects the **complete celebration lifecycle** in one joyful, culturally familiar platform for weddings, birthdays, Diwali, Christmas, housewarmings, baby showers, anniversaries, graduations, and festivals.

---

## Core Features

- **Role-Aware Authentication & Profiles:** Registration, login, JWT authentication, bcryptjs password hashing, duplicate email protection, protected routes, role-based access control (`host`, `guest`, `seller`, `traveller`, `admin`), and optional local demo login.

- **Celebration Management & Privacy Controls:** Create, edit, archive, and share celebrations using unique slugs, with three visibility modes (`Public`, `Unlisted`, `Private`) and independent contribution access controls (`Open`, `Invited Guests Only`, `Disabled`).

- **Private Guest List & Invitation Verification:** Host-only guest list management, individual guest addition, bulk CSV import, formula-safe CSV export, search/filter, access and contribution tracking, shareable/revocable invitation links, native Web Share API, local demo verification, and an Access Requests approval/rejection workflow. Guest emails and phone numbers are never exposed publicly.

- **Photorealistic Local Imagery:** Optimized locally stored photographs in `frontend/public/images/`, with lazy loading, fallbacks, and attribution documented in [docs/image-attribution.md](docs/image-attribution.md).

- **Collaborative Wishlists & Atomic Duplicate Prevention:** Transactional gift reservation prevents two guests from reserving the same gift. Concurrent reservation tests verify `[201, 409]`. Supports reservation release and expiry logic.

- **Simulated Group Contributions:** Goal progress tracking, target caps, optimistic concurrency, and `Idempotency-Key` protection. Clearly labelled simulated/demo functionality; no real payment gateway.

- **Pre-owned & New Marketplace:** Create, search, filter, sort, upload images, reserve, mark items as sold, prevent double-selling, and relist items after celebrations.

- **Wishlist-to-Marketplace Fulfilment:** Matches unfulfilled wishes with available marketplace listings and atomically marks the wish as `fulfilled` and the listing as `sold`.

- **Community-Powered Delivery (Prototype Simulation):** Deterministic 0–100 route-match scoring based on route overlap, estimated detour distance, travel date, capacity, and fee. Includes delivery requests, acceptance, and simulated six-digit Pickup & Delivery OTP verification.

- **Event-Driven Notifications:** Dynamically generated from reservations, contributions, sales, deliveries, and report updates.

- **Admin Control Center:** Live-calculated statistics and a report moderation queue without hardcoded dashboard figures.

---

## Architecture & Tech Stack

**Frontend**
- React 18
- TypeScript
- Vite
- Tailwind CSS
- React Router
- TanStack Query
- React Hook Form
- Zod
- Lucide React

**Backend**
- Node.js 26 development environment
- TypeScript
- AWS Lambda-compatible API Gateway HTTP API v2 handler
- Zod
- bcryptjs
- jsonwebtoken
- AWS SDK for JavaScript v3

**Storage Adapters**

The application uses interchangeable storage adapters without duplicating business logic.

| Configuration | Implementation |
|---|---|
| `DATABASE_PROVIDER=local` | Atomic mutex-serialized JSON database |
| `DATABASE_PROVIDER=dynamodb` | DynamoDB single-table design with GSI1, GSI2 and TTL |
| `STORAGE_PROVIDER=local` | Local filesystem storage |
| `STORAGE_PROVIDER=s3` | Private Amazon S3 bucket |

Local database path: `backend/.data/db.json`

Local uploads path: `backend/.data/uploads`

**AWS Infrastructure (Prepared, Not Deployed)**

- AWS Serverless Application Model (SAM)
- AWS Lambda-compatible API handler
- DynamoDB infrastructure definition
- Private S3 bucket configuration
- CloudFormation/SAM template
- Example least-privilege deployment policy

Infrastructure definitions are available under `infrastructure/`.

---

## AWS Integration & Serverless Validation

ShagunSaathi incorporates AWS SAM CLI into its serverless development and build workflow.

The project was developed and tested locally without Docker, AWS cloud deployment, or AWS credentials.

**Environment verified:**
- AWS SAM CLI: `1.175.0`
- Node.js: `v26.15.1`
- Lambda runtime target: `nodejs24.x`
- Lambda architecture: `arm64`

### Verified AWS SAM CLI Workflow

| Command | Verification |
|---|---|
| `npm run sam:validate` | SAM template validation and linting passed |
| `npm run sam:build` | Both Lambda function artifacts built successfully |
| `npm run test:sam-handler` | 6/6 checks passed against actual built Lambda artifacts |

The custom Node.js test harness imports the built Lambda handlers and executes them using isolated local database and storage adapters, with AWS environment variables stripped.

Additional backend integration testing: **10/10 tests passed**.

**Important:** The Node.js harness tests the built handlers directly. It is not a Docker-based `sam local invoke` execution.

No AWS cloud resources have been deployed.

---

## Quick Start – Local Development

The application can run locally without AWS credentials, Docker, cloud deployment, or paid infrastructure.

### Prerequisites

- Node.js 22 or later
- npm 10 or later
- AWS SAM CLI for the serverless validation/build workflow

### 1. Install Dependencies

```bash
npm run install:all
```

### 2. Optional Environment Configuration

Copy `.env.example` to `.env`. Local defaults work without additional configuration.

```bash
cp .env.example .env
```

### 3. Seed Demo Data

```bash
npm run seed
```

To reset and reseed:

```bash
npm --prefix backend run seed -- --reset
```

### 4. Start the Application

```bash
npm run dev
```

**Frontend:** http://localhost:5173  
**Backend API:** http://127.0.0.1:4000/api/health

---

## Demo Accounts

**Password for all demo accounts:** `Shagun@2026`

| Role | Email |
|---|---|
| Host | `host@shagunsaathi.demo` |
| Guest | `guest@shagunsaathi.demo` |
| Seller | `seller@shagunsaathi.demo` |
| Traveller | `traveller@shagunsaathi.demo` |
| Admin | `admin@shagunsaathi.demo` |

These are local demonstration accounts, not production credentials.

---

## Testing & Verification

Run the complete backend integration suite:

```bash
npm test
```

Run TypeScript checks:

```bash
npm run lint
```

Build the application:

```bash
npm run build
```

Validate the SAM template:

```bash
npm run sam:validate
```

Package and build Lambda artifacts:

```bash
npm run sam:build
```

Test the actual built Lambda handlers:

```bash
npm run test:sam-handler
```

### Reported Verification Results

- Backend integration tests: 10/10 passed.
- Built Lambda handler checks: 6/6 passed.
- SAM template validation: passed with linting.
- Lambda packaging: 27 files staged.
- SAM build: both Lambda functions built successfully.
- Forbidden-file audit of the API Lambda build artifact: passed.

---

## AWS Deployment Status & Cost-Conscious Development

| Item | Status |
|---|---|
| AWS SAM CLI | Installed and verified |
| SAM template | Validated |
| Lambda artifacts | Built locally |
| AWS cloud deployment | Not performed |
| AWS resources created for this project | None |
| AWS credentials used for the local verification | None |
| Docker | Not required |
| Public deployment URL | Not available; local prototype |

ShagunSaathi follows a local-first development approach to avoid cloud infrastructure charges during development and demonstration.

The SAM template contains infrastructure definitions for future deployment, but these resources have not been provisioned.

For detailed infrastructure and cost considerations, see [docs/cost-review.md](docs/cost-review.md).

---

## Known Limitations

- Financial contributions, marketplace purchases, and delivery fees are simulated. There is no real UPI, Razorpay, or Stripe integration.
- Delivery matching uses seeded Indian city coordinates and simulated six-digit OTPs. There is no live GPS tracking, KYC, physical custody verification, or courier insurance.
- Image uploads default to local filesystem storage.
- Rate limiting is in-memory per process and intended for local/single-instance usage.
- AWS infrastructure definitions are prepared but not deployed.

---

## Project Documentation

- [Architecture](docs/architecture.md)
- [Database Design](docs/database-design.md)
- [API Documentation](docs/api-documentation.md)
- [Cost Review](docs/cost-review.md)
- [Demo Script](docs/demo-script.md)
- [Image Attribution](docs/image-attribution.md)

---

## Vision

ShagunSaathi aims to make celebrations more organised, collaborative, accessible, and meaningful.

By connecting event planning, wishlists, gifting, resale, and community coordination, we want to make it easier for people to celebrate together while giving useful items a longer life.

**ShagunSaathi – Har celebration ka apna Saathi!**
