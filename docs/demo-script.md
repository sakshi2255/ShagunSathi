# ShagunSaathi — 3-Minute Winter Hacks 2026 Demo Script

> All contributions, seller transactions, and OTP deliveries shown below are clearly marked **Simulated / Demo**. Do not present local mocks as live AWS cloud services.

## 0:00 – 0:20 | The Problem
- Show the ShagunSaathi landing page (`/`).
- Say: *"Every wedding, birthday, Diwali, or housewarming creates duplicate gifts and unused decorations that gather dust. ShagunSaathi connects the entire celebration lifecycle — wishlist planning, duplicate-free reservations, pre-owned marketplace fulfilment, and community-powered delivery."*
- Point out the live platform counters pulled directly from persistent storage.

## 0:20 – 0:45 | Create a Celebration & Wishlist
- Sign in using the one-click **Host** demo account (`host@shagunsaathi.demo`).
- Click **New Celebration** → create a Diwali or Housewarming event with a custom share link slug.
- Open the celebration page → click **Add Wish** → add a *"Brass Urli & Diya Set"* (Pre-owned Preferred) and a group contribution goal.

## 0:45 – 1:10 | Guest Reserves a Requirement
- Copy the public share link.
- Switch to **Guest** demo account (`guest@shagunsaathi.demo`).
- Open the celebration page → click **Reserve Gift** on the item → confirm atomic lock.

## 1:10 – 1:30 | Duplicate Reservation Prevention
- Open a second browser tab or switch to another account.
- Show that the item is already locked as **Reserved by Rohan Kulkarni** — and demonstrate our automated concurrency test (`npm test`) proving simultaneous `Promise.all` requests return strictly `[201, 409]`.

## 1:30 – 1:55 | Pre-Owned Marketplace Fulfilment
- Navigate to **Marketplace** → filter by condition `Like New` / `Gently Used`.
- Back on an available wishlist item, click **Find Matches** → click **Fulfil with this** → both the wishlist wish and marketplace listing atomically update to `Fulfilled` and `Sold`.
- Mention post-event **Relist** so items live on for the next celebration.

## 1:55 – 2:20 | Community-Powered Delivery & Simulated OTP
- Navigate to **Delivery** → search `Mumbai → Pune` with medium package size.
- Highlight the deterministic match score breakdown (Route Overlap, Detour km, Date, Capacity, Fee).
- Request delivery → switch to **Traveller** (`traveller@shagunsaathi.demo`) → **Accept Delivery** → verify Pickup OTP → verify Delivery OTP → status becomes **Delivered (Simulated)**.

## 2:20 – 2:45 | Architecture & AWS Readiness
- Honestly state: *"Today's live demo runs 100% locally at ₹0 cost using our atomic mutex-serialized database adapter and local file store. The exact same Lambda-compatible handler switches to AWS DynamoDB, S3, API Gateway HTTP API, and Lambda via `DATABASE_PROVIDER=dynamodb` and `STORAGE_PROVIDER=s3`. Our `infrastructure/template.yaml` is prepared and deliberately held back from deployment to enforce strict ₹0 out-of-pocket safety until our non-root IAM deployer permissions and Free Plan credits are verified."*

## 2:45 – 3:00 | Impact & Differentiator
- Briefly show the **Admin Control Center** with live calculated metrics.
- Close with: *"ShagunSaathi — Har celebration ka apna Saathi. Gifts that matter. Things that live on."*
