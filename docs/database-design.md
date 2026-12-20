# Database Design — `ShagunSaathiData` Single-Table Model

Both `LocalDatabaseAdapter` (atomic mutex-serialized JSON store) and `DynamoDbAdapter` (AWS SDK v3 `DynamoDBDocumentClient`) implement the exact same single-table key schema, GSIs, conditional checks, transactions, and TTL filtering.

## Keys & Indexes

- **Primary Key:** `PK` (Partition Key, `S`) + `SK` (Sort Key, `S`)
- **GSI1:** `GSI1PK` (`S`) + `GSI1SK` (`S`) — Projection: `ALL`
- **GSI2:** `GSI2PK` (`S`) + `GSI2SK` (`S`) — Projection: `ALL`
- **TTL Attribute:** `ttl` (Unix epoch seconds; enabled for idempotency record cleanup)

## Entity Access Patterns

| Entity | PK | SK | GSI1PK / GSI1SK | GSI2PK / GSI2SK |
| --- | --- | --- | --- | --- |
| `User` | `USER#<id>` | `PROFILE` | `USER_EMAIL#<email>` / `PROFILE` | — |
| `Celebration` | `EVENT#<id>` | `DETAILS` | `EVENT_SLUG#<slug>` / `DETAILS` | `ENTITY#EVENT` / `CREATED#<ts>#<id>` |
| `WishlistItem` | `EVENT#<eventId>` | `ITEM#<id>` | `ENTITY#ITEM` / `EVENT#<eventId>#<id>` | — |
| `Reservation` | `ITEM#<itemId>` | `RESERVATION#<id>` | `USER_RES#<userId>` / `CREATED#<ts>#<id>` | `ENTITY#RESERVATION` / `STATUS#<status>#<expiresAt>` |
| `Contribution` | `GOAL#<itemId>` | `CONTRIBUTION#<id>` | `USER_CONTRIB#<userId>` / `CREATED#<ts>#<id>` | `ENTITY#CONTRIBUTION` / `EVENT#<eventId>#<id>` |
| `Idempotency` | `IDEMP#<key>` | `CONTRIBUTION` | — | — (TTL: 7 days) |
| `MarketplaceListing` | `LISTING#<id>` | `DETAILS` | `SELLER#<sellerId>` / `CREATED#<ts>#<id>` | `ENTITY#LISTING` / `STATUS#<status>#<ts>` |
| `TravellerRoute` | `TRAVELLER#<userId>` | `TRIP#<id>` | `ENTITY#TRIP` / `DATE#<date>#<id>` | — |
| `Delivery` | `DELIVERY#<id>` | `DETAILS` | `TRAVELLER_DEL#<id>` or `REQ_DEL#<id>` / `CREATED#<ts>#<id>` | `ENTITY#DELIVERY` / `STATUS#<status>#<ts>` |
| `Notification` | `USER#<userId>` | `NOTIF#<ts>#<id>` | — | — |
| `Report` | `REPORT#<id>` | `DETAILS` | `ENTITY#REPORT` / `STATUS#<status>#<ts>` | — |

## Transaction Boundaries

1. **Reserve Wishlist Item** (with optional Marketplace Fulfilment):
   - `Update` WishlistItem `WHERE status = 'available'` → `reserved` (or `fulfilled` if linked listing)
   - `Put` Reservation record `WHERE attribute_not_exists(PK)`
   - Optional `Update` MarketplaceListing `WHERE status = 'available'` → `sold`
2. **Release Reservation**:
   - `Update` Reservation `WHERE status = 'active'` → `cancelled`
   - `Update` WishlistItem `WHERE activeReservationId = <resId>` → `available`
3. **Simulated Group Contribution**:
   - Check `IDEMP#<key>` if provided
   - `Update` WishlistItem `WHERE contributedAmount = <snapshot>` (optimistic concurrency)
   - `Put` Contribution record `WHERE attribute_not_exists(PK)`
   - `Put` Idempotency record (7-day TTL)

## Security Notes

- Passwords are stored exclusively as `bcryptjs` hashes (`passwordHash`), stripped before returning `PublicUser`.
- No secrets, API keys, or real payment card/UPI details are stored.
