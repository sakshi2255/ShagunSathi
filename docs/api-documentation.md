# ShagunSaathi API Documentation

Base URL (local): `http://127.0.0.1:4000/api`  
Authentication: `Authorization: Bearer <jwt_token>`

## Health & Public Stats
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| GET | `/health` | Public | Service health, DB & storage provider info |
| GET | `/stats/public` | Public | Live aggregate celebration, marketplace & demo metrics |

## Authentication & Profile
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| POST | `/auth/register` | Public | Register user (prevents duplicate email, hashes password) |
| POST | `/auth/login` | Public | Sign in and obtain JWT |
| GET | `/auth/me` | Required | Current authenticated user profile |
| PATCH | `/auth/profile` | Required | Update display name, city, bio, phone, active roles |
| GET | `/me/summary` | Required | Role-aware dashboard summary across all modules |

## Image Uploads
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| POST | `/uploads` | Required | Upload validated PNG/JPG/WebP/GIF (base64 JSON, max 5 MB) |
| GET | `/uploads/:key` | Public | Retrieve uploaded file from active storage adapter |

## Celebrations & Wishlist
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| GET | `/celebrations` | Optional | List public celebrations (`?category=&search=&hostId=me`) |
| POST | `/celebrations` | Required | Create celebration with unique slug |
| GET | `/celebrations/:idOrSlug` | Optional | Fetch celebration details, items, summary & contributions (private restricted to host/admin) |
| PATCH | `/celebrations/:id` | Host/Admin | Update celebration metadata or status |
| DELETE | `/celebrations/:id` | Host/Admin | Archive celebration (`?hard=true` deletes) |
| POST | `/celebrations/:eventId/items` | Host/Admin | Add wishlist item or contribution goal |
| PATCH | `/celebrations/:eventId/items/:itemId` | Host/Admin | Edit wishlist item |
| DELETE | `/celebrations/:eventId/items/:itemId` | Host/Admin | Delete wishlist item |
| GET | `/celebrations/:eventId/items/:itemId/matches` | Public | Ranked marketplace listings matching the wishlist item |
| GET | `/celebrations/:eventId/items/:itemId/reservations` | Public | Reservation history for item |
| POST | `/celebrations/:eventId/items/:itemId/reserve` | Required | **Atomic** reserve (or fulfil with `linkedListingId`) |
| POST | `/celebrations/:eventId/items/:itemId/reservations/:resId/release` | Guest/Host/Admin | **Atomic** reservation release |
| GET | `/celebrations/:eventId/items/:itemId/contributions` | Public | Group contribution history |
| POST | `/celebrations/:eventId/items/:itemId/contributions` | Required | **Atomic** simulated contribution (`Idempotency-Key` supported) |
| POST | `/reservations/expire` | Admin | Manually trigger overdue reservation expiry |

## Marketplace
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| GET | `/marketplace` | Public | Filter/search/sort listings (`?search=&category=&condition=&status=&minPrice=&maxPrice=&sort=`) |
| POST | `/marketplace` | Required | Create new or pre-owned listing |
| GET | `/marketplace/:id` | Public | Listing details |
| PATCH | `/marketplace/:id` | Seller/Admin | Edit listing |
| DELETE | `/marketplace/:id` | Seller/Admin | Delete listing |
| POST | `/marketplace/:id/reserve` | Required | Atomic conditional reserve (`available → reserved`) |
| POST | `/marketplace/:id/sold` | Seller/Buyer/Admin | Mark listing sold (simulated) |
| POST | `/marketplace/:id/relist` | Seller/Buyer/Admin | Relist after a celebration |

## Community Delivery (Prototype Simulation)
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| GET | `/delivery/routes` | Public | List active traveller routes |
| POST | `/delivery/routes` | Required | Publish traveller route |
| GET | `/delivery/matches` | Public | Deterministic route match scoring (`?pickupLocation=&destination=&preferredDate=&packageSize=&deliveryFee=`) |
| GET | `/delivery/requests` | Optional | List delivery requests (OTPs visible only to sender/traveller/admin) |
| POST | `/delivery/requests` | Required | Create delivery request |
| POST | `/delivery/requests/:id/accept` | Required | Accept delivery & generate simulated 6-digit OTPs |
| POST | `/delivery/requests/:id/pickup` | Traveller/Admin | Confirm simulated pickup OTP |
| POST | `/delivery/requests/:id/complete` | Traveller/Admin | Confirm simulated delivery OTP |

## Notifications, Reports & Admin
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| GET | `/notifications` | Required | Current user's event-driven notifications |
| POST | `/notifications/:id/read` | Required | Mark notification read |
| POST | `/notifications/read-all` | Required | Mark all notifications read |
| POST | `/reports` | Required | Report a listing, celebration, or user |
| GET | `/admin/overview` | Admin | Live computed platform stats, users, events, listings, reports |
| POST | `/admin/reports/:id/resolve` | Admin | Resolve/dismiss report and optionally archive target |
