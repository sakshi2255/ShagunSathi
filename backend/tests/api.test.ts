import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { LocalDatabaseAdapter } from '../src/adapters/localDb.adapter.js';
import { LocalStorageAdapter } from '../src/adapters/localStorage.adapter.js';
import { resetAdapters, setAdaptersForTest } from '../src/adapters/index.js';
import { handler } from '../src/handlers/api.js';
import { resetRateLimits } from '../src/middleware/rateLimit.js';
import type { ApiGatewayV2Event } from '../src/utils/http.js';

let tmpDir = '';

async function callApi(
  method: string,
  urlPath: string,
  options: { token?: string; body?: unknown; query?: Record<string, string>; headers?: Record<string, string> } = {},
) {
  const event: ApiGatewayV2Event = {
    version: '2.0',
    rawPath: urlPath,
    headers: {
      ...(options.token ? { authorization: `Bearer ${options.token}` } : {}),
      ...(options.headers || {}),
    },
    queryStringParameters: options.query,
    requestContext: {
      http: { method, path: urlPath, sourceIp: 'test-client' },
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    isBase64Encoded: false,
  };
  const res = await handler(event);
  return {
    status: res.statusCode,
    data: res.body ? JSON.parse(res.body) : null,
  };
}

describe('ShagunSaathi Backend Integration & Concurrency Tests', () => {
  let hostToken = '';
  let guest1Token = '';
  let guest2Token = '';
  let sellerToken = '';
  let travellerToken = '';
  let adminToken = '';

  before(async () => {
    resetRateLimits();
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'shagunsaathi-test-'));
    const db = new LocalDatabaseAdapter(path.join(tmpDir, 'db.json'));
    const storage = new LocalStorageAdapter(path.join(tmpDir, 'uploads'));
    setAdaptersForTest({ db, storage });

    // Create an admin user directly in local DB for admin RBAC tests
    const bcrypt = await import('bcryptjs');
    const now = new Date().toISOString();
    await db.put({
      PK: 'USER#usr_admin_test',
      SK: 'PROFILE',
      GSI1PK: 'USER_EMAIL#admin@test.local',
      GSI1SK: 'PROFILE',
      entityType: 'User',
      id: 'usr_admin_test',
      name: 'Test Admin',
      email: 'admin@test.local',
      passwordHash: await bcrypt.default.hash('AdminPass123', 6),
      roles: ['admin', 'host', 'guest', 'seller', 'traveller'],
      createdAt: now,
      updatedAt: now,
    } as never);
  });

  after(async () => {
    resetAdapters();
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('1. Health endpoint responds with local provider status', async () => {
    const res = await callApi('GET', '/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.data.status, 'ok');
    assert.equal(res.data.databaseProvider, 'local');
  });

  it('2. Authentication: register, duplicate prevention, login, invalid credentials & RBAC', async () => {
    const hostReg = await callApi('POST', '/api/auth/register', {
      body: { name: 'Ananya Host', email: 'host@test.local', password: 'Password123', roles: ['host', 'guest'] },
    });
    assert.equal(hostReg.status, 201);
    hostToken = hostReg.data.token;

    // Duplicate email rejected
    const dup = await callApi('POST', '/api/auth/register', {
      body: { name: 'Dup Host', email: 'HOST@test.local', password: 'Password123' },
    });
    assert.equal(dup.status, 409);

    // Invalid password rejected
    const badLogin = await callApi('POST', '/api/auth/login', {
      body: { email: 'host@test.local', password: 'WrongPassword' },
    });
    assert.equal(badLogin.status, 401);

    // Unauthorized access rejected
    const unauth = await callApi('GET', '/api/auth/me');
    assert.equal(unauth.status, 401);

    // Non-admin blocked from admin overview
    const forbidden = await callApi('GET', '/api/admin/overview', { token: hostToken });
    assert.equal(forbidden.status, 403);

    // Register remaining roles
    guest1Token = (
      await callApi('POST', '/api/auth/register', {
        body: { name: 'Guest One', email: 'guest1@test.local', password: 'Password123', roles: ['guest'] },
      })
    ).data.token;
    guest2Token = (
      await callApi('POST', '/api/auth/register', {
        body: { name: 'Guest Two', email: 'guest2@test.local', password: 'Password123', roles: ['guest'] },
      })
    ).data.token;
    sellerToken = (
      await callApi('POST', '/api/auth/register', {
        body: { name: 'Seller Meera', email: 'seller@test.local', password: 'Password123', roles: ['seller'] },
      })
    ).data.token;
    travellerToken = (
      await callApi('POST', '/api/auth/register', {
        body: { name: 'Traveller Kabir', email: 'traveller@test.local', password: 'Password123', roles: ['traveller'] },
      })
    ).data.token;
    adminToken = (
      await callApi('POST', '/api/auth/login', {
        body: { email: 'admin@test.local', password: 'AdminPass123' },
      })
    ).data.token;
    assert.ok(adminToken);
  });

  it('3. Celebrations: CRUD, public vs private visibility, validation', async () => {
    const invalid = await callApi('POST', '/api/celebrations', {
      token: hostToken,
      body: { title: 'Hi' },
    });
    assert.equal(invalid.status, 400);

    const created = await callApi('POST', '/api/celebrations', {
      token: hostToken,
      body: {
        title: 'Winter Housewarming Test',
        description: 'Testing public celebration wishlist lifecycle.',
        category: 'housewarming',
        eventDate: '2027-01-15',
        venue: 'Test Greens',
        city: 'Pune',
        visibility: 'public',
      },
    });
    assert.equal(created.status, 201);
    const ev = created.data.celebration;

    const fetched = await callApi('GET', `/api/celebrations/${ev.slug}`);
    assert.equal(fetched.status, 200);
    assert.equal(fetched.data.celebration.id, ev.id);

    // Private celebration hidden from other users
    const priv = await callApi('POST', '/api/celebrations', {
      token: hostToken,
      body: {
        title: 'Secret Surprise Party',
        description: 'Private event description here.',
        category: 'birthday',
        eventDate: '2027-02-01',
        venue: 'Home',
        city: 'Pune',
        visibility: 'private',
      },
    });
    const denied = await callApi('GET', `/api/celebrations/${priv.data.celebration.slug}`, {
      token: guest1Token,
    });
    assert.equal(denied.status, 403);
    const hostOk = await callApi('GET', `/api/celebrations/${priv.data.celebration.slug}`, {
      token: hostToken,
    });
    assert.equal(hostOk.status, 200);
  });

  it('4. Atomic Duplicate Reservation Prevention under concurrent requests', async () => {
    const evRes = await callApi('POST', '/api/celebrations', {
      token: hostToken,
      body: {
        title: 'Concurrency Proof Celebration',
        description: 'Testing two simultaneous guest reservations.',
        category: 'wedding',
        eventDate: '2027-03-10',
        venue: 'Grand Hall',
        city: 'Mumbai',
        visibility: 'public',
      },
    });
    const eventId = evRes.data.celebration.id;

    const itemRes = await callApi('POST', `/api/celebrations/${eventId}/items`, {
      token: hostToken,
      body: {
        name: 'Brass Diya Urli',
        description: 'Only one needed — must not allow duplicate reservation.',
        category: 'Home & Decor',
        fulfilmentMode: 'either',
        quantity: 1,
      },
    });
    assert.equal(itemRes.status, 201);
    const itemId = itemRes.data.item.id;

    // Fire TWO simultaneous reservation requests!
    const [r1, r2] = await Promise.all([
      callApi('POST', `/api/celebrations/${eventId}/items/${itemId}/reserve`, {
        token: guest1Token,
        body: { note: 'Guest 1 attempt' },
      }),
      callApi('POST', `/api/celebrations/${eventId}/items/${itemId}/reserve`, {
        token: guest2Token,
        body: { note: 'Guest 2 attempt' },
      }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    assert.deepEqual(statuses, [201, 409], 'Exactly one concurrent reservation must succeed and one must fail with 409');

    const winner = r1.status === 201 ? r1 : r2;
    const winnerToken = r1.status === 201 ? guest1Token : guest2Token;
    const loserToken = r1.status === 201 ? guest2Token : guest1Token;
    const resId = winner.data.reservation.id;

    // Release restores availability
    const rel = await callApi(
      'POST',
      `/api/celebrations/${eventId}/items/${itemId}/reservations/${resId}/release`,
      { token: winnerToken },
    );
    assert.equal(rel.status, 201);
    assert.equal(rel.data.item.status, 'available');

    // Loser can now legitimately reserve it
    const retry = await callApi('POST', `/api/celebrations/${eventId}/items/${itemId}/reserve`, {
      token: loserToken,
      body: { note: 'Second chance!' },
    });
    assert.equal(retry.status, 201);
  });

  it('5. Group Contributions: progress, limit enforcement, and idempotency', async () => {
    const ev = (
      await callApi('POST', '/api/celebrations', {
        token: hostToken,
        body: {
          title: 'Goal Test Event',
          description: 'Testing simulated group goal contributions.',
          category: 'diwali',
          eventDate: '2027-04-01',
          venue: 'Courtyard',
          city: 'Pune',
          visibility: 'public',
        },
      })
    ).data.celebration;

    const goal = (
      await callApi('POST', `/api/celebrations/${ev.id}/items`, {
        token: hostToken,
        body: {
          name: 'Espresso Machine Fund',
          fulfilmentMode: 'contribution',
          targetAmount: 5000,
          category: 'Appliances',
        },
      })
    ).data.item;

    // First simulated contribution with idempotency key
    const c1 = await callApi('POST', `/api/celebrations/${ev.id}/items/${goal.id}/contributions`, {
      token: guest1Token,
      headers: { 'Idempotency-Key': 'test-idem-key-001' },
      body: { amount: 3000, message: 'Best wishes!' },
    });
    assert.equal(c1.status, 201);
    assert.equal(c1.data.item.contributedAmount, 3000);
    assert.equal(c1.data.duplicate, false);

    // Duplicate retry with same idempotency key does NOT double count
    const cDup = await callApi('POST', `/api/celebrations/${ev.id}/items/${goal.id}/contributions`, {
      token: guest1Token,
      headers: { 'Idempotency-Key': 'test-idem-key-001' },
      body: { amount: 3000, message: 'Best wishes!' },
    });
    assert.equal(cDup.status, 201);
    assert.equal(cDup.data.duplicate, true);

    // Exceeding remaining target (₹2000 left) rejected
    const over = await callApi('POST', `/api/celebrations/${ev.id}/items/${goal.id}/contributions`, {
      token: guest2Token,
      body: { amount: 2500 },
    });
    assert.equal(over.status, 409);

    // Exact remaining finishes goal
    const c2 = await callApi('POST', `/api/celebrations/${ev.id}/items/${goal.id}/contributions`, {
      token: guest2Token,
      body: { amount: 2000 },
    });
    assert.equal(c2.status, 201);
    assert.equal(c2.data.item.status, 'funded');
    assert.equal(c2.data.item.contributedAmount, 5000);
  });

  it('6. Marketplace & Wishlist-to-Marketplace atomic fulfilment + relist', async () => {
    const listingRes = await callApi('POST', '/api/marketplace', {
      token: sellerToken,
      body: {
        title: 'Pre-owned Brass Urli Set',
        description: 'Gently used brass urli with gleaming finish for festive decor.',
        category: 'Home & Decor',
        price: 1500,
        originalPrice: 3000,
        condition: 'like_new',
        location: 'Mumbai',
        tags: ['brass', 'urli', 'festive'],
      },
    });
    assert.equal(listingRes.status, 201);
    const listingId = listingRes.data.listing.id;

    // Filter search finds listing
    const search = await callApi('GET', '/api/marketplace', { query: { search: 'urli', condition: 'like_new' } });
    assert.equal(search.status, 200);
    assert.ok(search.data.listings.some((l: { id: string }) => l.id === listingId));

    const ev = (
      await callApi('POST', '/api/celebrations', {
        token: hostToken,
        body: {
          title: 'Fulfilment Test Event',
          description: 'Testing wishlist to marketplace fulfilment.',
          category: 'housewarming',
          eventDate: '2027-05-01',
          venue: 'Villa',
          city: 'Pune',
          visibility: 'public',
        },
      })
    ).data.celebration;

    const item = (
      await callApi('POST', `/api/celebrations/${ev.id}/items`, {
        token: hostToken,
        body: {
          name: 'Brass Urli Bowl',
          category: 'Home & Decor',
          fulfilmentMode: 'pre_owned',
          targetAmount: 2000,
        },
      })
    ).data.item;

    // Match endpoint finds the listing
    const matches = await callApi('GET', `/api/celebrations/${ev.id}/items/${item.id}/matches`);
    assert.equal(matches.status, 200);
    assert.ok(matches.data.matches.some((m: { id: string }) => m.id === listingId));

    // Fulfil wishlist item with listing atomically
    const fulfil = await callApi('POST', `/api/celebrations/${ev.id}/items/${item.id}/reserve`, {
      token: guest1Token,
      body: { linkedListingId: listingId },
    });
    assert.equal(fulfil.status, 201);
    assert.equal(fulfil.data.item.status, 'fulfilled');

    // Listing cannot be reserved/sold again
    const doubleSell = await callApi('POST', `/api/marketplace/${listingId}/reserve`, { token: guest2Token });
    assert.equal(doubleSell.status, 409);

    // Relist after event restores availability
    const relist = await callApi('POST', `/api/marketplace/${listingId}/relist`, {
      token: guest1Token,
      body: { price: 1200 },
    });
    assert.equal(relist.status, 201);
    assert.equal(relist.data.listing.status, 'available');
    assert.equal(relist.data.listing.relistedCount, 1);
  });

  it('7. Community Delivery matching, simulated OTP verification & duplicate completion guard', async () => {
    const travelDate = '2027-06-10';
    const route = (
      await callApi('POST', '/api/delivery/routes', {
        token: travellerToken,
        body: {
          origin: 'Mumbai',
          destination: 'Pune',
          stops: ['Lonavala'],
          travelDate,
          availableCapacity: 'medium',
          maxWeightKg: 8,
          deliveryFee: 250,
        },
      })
    ).data.route;

    // Compatible match scores high & eligible
    const goodMatch = await callApi('GET', '/api/delivery/matches', {
      query: {
        pickupLocation: 'Mumbai',
        destination: 'Pune',
        preferredDate: travelDate,
        packageSize: 'medium',
        deliveryFee: '260',
      },
    });
    assert.equal(goodMatch.status, 200);
    const found = goodMatch.data.matches.find((m: { route: { id: string } }) => m.route.id === route.id);
    assert.ok(found.eligible);
    assert.ok(found.score >= 90);

    // Incompatible route (wrong cities) marked ineligible
    const badMatch = await callApi('GET', '/api/delivery/matches', {
      query: {
        pickupLocation: 'Chennai',
        destination: 'Kolkata',
        preferredDate: travelDate,
        packageSize: 'medium',
        deliveryFee: '260',
      },
    });
    const badFound = badMatch.data.matches.find((m: { route: { id: string } }) => m.route.id === route.id);
    assert.equal(badFound.eligible, false);

    // Request delivery
    const reqDel = await callApi('POST', '/api/delivery/requests', {
      token: hostToken,
      body: {
        pickupLocation: 'Mumbai',
        destination: 'Pune',
        preferredDate: travelDate,
        itemDetails: 'Wrapped brass diya box',
        packageSize: 'medium',
        deliveryFee: 260,
        routeId: route.id,
      },
    });
    assert.equal(reqDel.status, 201);
    const deliveryId = reqDel.data.delivery.id;

    // Accept delivery -> generates simulated OTPs
    const accepted = await callApi('POST', `/api/delivery/requests/${deliveryId}/accept`, {
      token: travellerToken,
      body: { routeId: route.id },
    });
    assert.equal(accepted.status, 201);
    const { pickupOtp, deliveryOtp } = accepted.data.delivery;
    assert.match(pickupOtp, /^\d{6}$/);
    assert.match(deliveryOtp, /^\d{6}$/);

    // Wrong OTP rejected
    const wrongOtp = await callApi('POST', `/api/delivery/requests/${deliveryId}/pickup`, {
      token: travellerToken,
      body: { otp: '000000' },
    });
    assert.equal(wrongOtp.status, 400);

    // Correct pickup OTP advances state
    const pickedUp = await callApi('POST', `/api/delivery/requests/${deliveryId}/pickup`, {
      token: travellerToken,
      body: { otp: pickupOtp },
    });
    assert.equal(pickedUp.status, 201);
    assert.equal(pickedUp.data.delivery.status, 'picked_up');

    // Correct delivery OTP completes delivery
    const done = await callApi('POST', `/api/delivery/requests/${deliveryId}/complete`, {
      token: travellerToken,
      body: { otp: deliveryOtp },
    });
    assert.equal(done.status, 201);
    assert.equal(done.data.delivery.status, 'delivered');

    // Duplicate completion rejected
    const dupDone = await callApi('POST', `/api/delivery/requests/${deliveryId}/complete`, {
      token: travellerToken,
      body: { otp: deliveryOtp },
    });
    assert.equal(dupDone.status, 409);
  });

  it('8. Notifications, Reports & Live Admin Statistics', async () => {
    const notifs = await callApi('GET', '/api/notifications', { token: hostToken });
    assert.equal(notifs.status, 200);
    assert.ok(notifs.data.notifications.length > 0, 'Host should have real event-driven notifications');

    const adminOverview = await callApi('GET', '/api/admin/overview', { token: adminToken });
    assert.equal(adminOverview.status, 200);
    assert.ok(adminOverview.data.stats.totalUsers >= 6);
    assert.equal(adminOverview.data.stats.contributions.totalSimulatedAmount, 5000);
    assert.equal(adminOverview.data.stats.deliveries.delivered, 1);

    // Report a listing and moderate it
    const listingId = adminOverview.data.listings[0].id;
    const report = await callApi('POST', '/api/reports', {
      token: guest2Token,
      body: { targetType: 'listing', targetId: listingId, reason: 'Test moderation check' },
    });
    assert.equal(report.status, 201);

    const resolved = await callApi('POST', `/api/admin/reports/${report.data.report.id}/resolve`, {
      token: adminToken,
      body: { status: 'dismissed', adminNote: 'Looks good' },
    });
    assert.equal(resolved.status, 201);
    assert.equal(resolved.data.report.status, 'dismissed');
  });
});
