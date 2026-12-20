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
    // Private event returns welcoming landing preview ONLY — zero wishlist, zero contributions, accessGranted=false
    assert.equal(denied.status, 200);
    assert.equal(denied.data.celebration.accessGranted, false);
    assert.equal(denied.data.celebration.items.length, 0);
    assert.equal(denied.data.celebration.contributions.length, 0);
    assert.equal(denied.data.celebration.invitationToken, undefined);

    const hostOk = await callApi('GET', `/api/celebrations/${priv.data.celebration.slug}`, {
      token: hostToken,
    });
    assert.equal(hostOk.status, 200);
    assert.equal(hostOk.data.celebration.accessGranted, true);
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

  it('9. Visibility modes (public/unlisted/private) & guest-list contact privacy', async () => {
    const unlisted = (
      await callApi('POST', '/api/celebrations', {
        token: hostToken,
        body: {
          title: 'Unlisted Family Brunch',
          description: 'Only reachable via share link.',
          category: 'anniversary',
          eventDate: '2027-07-01',
          venue: 'Terrace Cafe',
          city: 'Mumbai',
          visibility: 'unlisted',
          contributionAccess: 'invited_only',
        },
      })
    ).data.celebration;

    const priv = (
      await callApi('POST', '/api/celebrations', {
        token: hostToken,
        body: {
          title: 'Private Royal Wedding',
          description: 'Invited family and close friends only.',
          category: 'wedding',
          eventDate: '2027-08-12',
          venue: 'Heritage Haveli',
          city: 'Jaipur',
          visibility: 'private',
          contributionAccess: 'invited_only',
        },
      })
    ).data.celebration;

    // Neither unlisted nor private appears in public discovery list
    const pubList = await callApi('GET', '/api/celebrations');
    assert.equal(pubList.status, 200);
    assert.ok(!pubList.data.celebrations.some((c: { id: string }) => c.id === unlisted.id));
    assert.ok(!pubList.data.celebrations.some((c: { id: string }) => c.id === priv.id));

    // Unlisted event IS viewable via direct slug, but invitationToken is stripped for non-host
    const unlistedView = await callApi('GET', `/api/celebrations/${unlisted.slug}`);
    assert.equal(unlistedView.status, 200);
    assert.equal(unlistedView.data.celebration.accessGranted, true);
    assert.equal(unlistedView.data.celebration.canContribute, false);
    assert.equal(unlistedView.data.celebration.invitationToken, undefined);

    // Unauthorized user CANNOT read or mutate another host's guest list
    const unauthGuests = await callApi('GET', `/api/celebrations/${priv.id}/guests`, { token: guest1Token });
    assert.equal(unauthGuests.status, 403);
    const unauthAdd = await callApi('POST', `/api/celebrations/${priv.id}/guests`, {
      token: guest1Token,
      body: { fullName: 'Sneaky Guest', email: 'sneaky@test.local' },
    });
    assert.equal(unauthAdd.status, 403);
    const unauthSettings = await callApi('PATCH', `/api/celebrations/${priv.id}/access-settings`, {
      token: guest1Token,
      body: { visibility: 'public' },
    });
    assert.equal(unauthSettings.status, 403);

    // Host adds an invited guest
    const added = await callApi('POST', `/api/celebrations/${priv.id}/guests`, {
      token: hostToken,
      body: {
        fullName: 'Asha Sharma',
        email: 'asha@family.local',
        phone: '9876501111',
        category: 'brides_family',
        status: 'invited',
        canContribute: true,
      },
    });
    assert.equal(added.status, 201);

    // Host adds a secret gift + goal on private celebration
    const secretItem = (
      await callApi('POST', `/api/celebrations/${priv.id}/items`, {
        token: hostToken,
        body: { name: 'Secret Dinner Set', fulfilmentMode: 'either', category: 'Kitchen & Dining' },
      })
    ).data.item;
    const secretGoal = (
      await callApi('POST', `/api/celebrations/${priv.id}/items`, {
        token: hostToken,
        body: { name: 'Secret Honeymoon Fund', fulfilmentMode: 'contribution', targetAmount: 10000, category: 'Experiences' },
      })
    ).data.item;

    // Uninvited visitor CANNOT see wishlist items or guest contacts
    const strangerView = await callApi('GET', `/api/celebrations/${priv.slug}`);
    assert.equal(strangerView.status, 200);
    assert.equal(strangerView.data.celebration.accessGranted, false);
    assert.equal(strangerView.data.celebration.items.length, 0);
    assert.equal(strangerView.data.celebration.guests, undefined);

    // Uninvited visitor CANNOT reserve or contribute (403 Forbidden!)
    const strangerReserve = await callApi('POST', `/api/celebrations/${priv.id}/items/${secretItem.id}/reserve`, {
      token: guest2Token,
      body: {},
    });
    assert.equal(strangerReserve.status, 403);
    const strangerContrib = await callApi('POST', `/api/celebrations/${priv.id}/items/${secretGoal.id}/contributions`, {
      token: guest2Token,
      body: { amount: 1000 },
    });
    assert.equal(strangerContrib.status, 403);

    // Invalid guest verification returns generic denial message (does NOT leak contacts)
    const badVerify = await callApi('POST', `/api/celebrations/${priv.id}/guest-access`, {
      body: { fullName: 'Asha Sharma', email: 'wrong@family.local' },
    });
    assert.equal(badVerify.status, 201);
    assert.equal(badVerify.data.eligible, false);
    assert.match(badVerify.data.message, /haven't received an invitation/i);

    // Valid invited guest verifies -> gets scoped session token
    const goodVerify = await callApi('POST', `/api/celebrations/${priv.id}/guest-access`, {
      body: { fullName: 'Asha Sharma', phone: '+91 98765-01111' },
    });
    assert.equal(goodVerify.status, 201);
    assert.equal(goodVerify.data.eligible, true);
    const guestAccessToken = goodVerify.data.accessToken;
    assert.ok(guestAccessToken);

    // Verified guest CAN view wishlist AND reserve & contribute
    const guestView = await callApi('GET', `/api/celebrations/${priv.slug}`, {
      headers: { 'X-Guest-Access-Token': guestAccessToken },
    });
    assert.equal(guestView.data.celebration.accessGranted, true);
    assert.equal(guestView.data.celebration.canContribute, true);
    assert.equal(guestView.data.celebration.items.length, 2);

    const guestContrib = await callApi('POST', `/api/celebrations/${priv.id}/items/${secretGoal.id}/contributions`, {
      headers: { 'X-Guest-Access-Token': guestAccessToken },
      body: { amount: 2500, message: 'Blessings from Asha Masi!' },
    });
    assert.equal(guestContrib.status, 201);
    assert.equal(guestContrib.data.item.contributedAmount, 2500);

    // Disabled contribution mode blocks even verified guests!
    const disableRes = await callApi('PATCH', `/api/celebrations/${priv.id}/access-settings`, {
      token: hostToken,
      body: { contributionAccess: 'disabled' },
    });
    assert.equal(disableRes.status, 200);
    const blockedWhenDisabled = await callApi(
      'POST',
      `/api/celebrations/${priv.id}/items/${secretGoal.id}/contributions`,
      { headers: { 'X-Guest-Access-Token': guestAccessToken }, body: { amount: 500 } },
    );
    assert.equal(blockedWhenDisabled.status, 403);

    // Access request -> Host approval -> Newly approved visitor can access!
    const reqRes = await callApi('POST', `/api/celebrations/${priv.id}/access-requests`, {
      body: {
        fullName: 'Vikram Cousin',
        relationship: "Groom's cousin",
        email: 'vikram@cousin.local',
        message: 'Please let me join!',
      },
    });
    assert.equal(reqRes.status, 201);
    assert.equal(reqRes.data.status, 'pending');

    // Approve request as host
    const approved = await callApi(
      'POST',
      `/api/celebrations/${priv.id}/access-requests/${reqRes.data.requestId}/approve`,
      { token: hostToken, body: { category: 'grooms_family', canContribute: true } },
    );
    assert.equal(approved.status, 201);
    assert.equal(approved.data.request.status, 'approved');

    // Re-open verification -> now eligible!
    const newlyApproved = await callApi('POST', `/api/celebrations/${priv.id}/guest-access`, {
      body: { fullName: 'Vikram Cousin', email: 'vikram@cousin.local' },
    });
    assert.equal(newlyApproved.data.eligible, true);

    // Second request -> Host rejection -> remains denied
    const req2 = await callApi('POST', `/api/celebrations/${priv.id}/access-requests`, {
      body: { fullName: 'Random Visitor', relationship: 'Unknown', email: 'rand@test.local' },
    });
    const rej = await callApi(
      'POST',
      `/api/celebrations/${priv.id}/access-requests/${req2.data.requestId}/reject`,
      { token: hostToken, body: { reviewNote: 'Not recognized' } },
    );
    assert.equal(rej.status, 201);
    assert.equal(rej.data.request.status, 'rejected');

    const stillDenied = await callApi('POST', `/api/celebrations/${priv.id}/guest-access`, {
      body: { fullName: 'Random Visitor', email: 'rand@test.local' },
    });
    assert.equal(stillDenied.data.eligible, false);

    // Regenerating invitation token replaces old token
    const oldToken = priv.invitationToken;
    const regen = await callApi('POST', `/api/celebrations/${priv.id}/invitation-links/regenerate`, {
      token: hostToken,
    });
    assert.equal(regen.status, 201);
    assert.notEqual(regen.data.invitationToken, oldToken);
  });

  it('10. AWS Pre-deployment Guards: DEMO_MODE=false blocks demo login & S3 key prefix normalization', async () => {
    const { S3StorageAdapter } = await import('../src/adapters/s3Storage.adapter.js');
    const s3 = new S3StorageAdapter('ap-south-1', 'test-bucket');
    assert.equal(s3.getPublicUrl('img_abc.png'), '/api/uploads/img_abc.png');
    assert.equal(s3.getPublicUrl('uploads/img_abc.png'), '/api/uploads/img_abc.png');

    // Seed an isDemo user and confirm login is rejected when DEMO_MODE=false
    const reg = await callApi('POST', '/api/auth/register', {
      body: { name: 'Demo Account Test', email: 'demo-guard@test.local', password: 'Password123' },
    });
    assert.equal(reg.status, 201);
    const { getAdapters } = await import('../src/adapters/index.js');
    await getAdapters().db.update(`USER#${reg.data.user.id}`, 'PROFILE', { isDemo: true });

    const prevDemo = process.env.DEMO_MODE;
    process.env.DEMO_MODE = 'false';
    try {
      const blocked = await callApi('POST', '/api/auth/login', {
        body: { email: 'demo-guard@test.local', password: 'Password123' },
      });
      assert.equal(blocked.status, 401);
    } finally {
      if (prevDemo === undefined) delete process.env.DEMO_MODE;
      else process.env.DEMO_MODE = prevDemo;
    }

    // Verify CORS headers match template.yaml (AllowCredentials=false, X-Guest-Access-Token allowed, disallowed origin omitted)
    const { buildCorsHeaders } = await import('../src/utils/http.js');
    const allowedCors = buildCorsHeaders('https://main.example.amplifyapp.com', ['https://main.example.amplifyapp.com']);
    assert.equal(allowedCors['Access-Control-Allow-Origin'], 'https://main.example.amplifyapp.com');
    assert.equal(allowedCors['Access-Control-Allow-Credentials'], undefined);
    assert.match(allowedCors['Access-Control-Allow-Headers'], /X-Guest-Access-Token/);
    const deniedCors = buildCorsHeaders('https://evil.example.com', ['https://main.example.amplifyapp.com']);
    assert.equal(deniedCors['Access-Control-Allow-Origin'], undefined);
    assert.equal(deniedCors['Access-Control-Allow-Credentials'], undefined);
  });
});
