import { getAdapters } from '../adapters/index.js';
import type { TransactOperation } from '../adapters/db.interface.js';
import { getConfig } from '../config/env.js';
import type {
  CelebrationRecord,
  ContributionRecord,
  FulfilmentMode,
  IdempotencyRecord,
  ItemPriority,
  MarketplaceListingRecord,
  ReservationRecord,
  WishlistItemRecord,
} from '../types/models.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import type { AuthContext } from '../utils/http.js';
import { newId, nowIso, roundMoney } from '../utils/id.js';
import { resolveGuestSession } from './guest.service.js';
import { createNotification } from './notification.service.js';

async function resolveActorForCelebration(
  ev: CelebrationRecord,
  auth: AuthContext | null,
  guestAccessToken?: string,
): Promise<{
  actorId: string;
  actorName: string;
  guestRecordId?: string;
}> {
  const isHost = Boolean(auth && ev.hostId === auth.userId);
  const isAdmin = Boolean(auth && auth.roles.includes('admin'));
  const accessMode = ev.contributionAccess || 'open';

  const guestData = await resolveGuestSession(ev.id, guestAccessToken);

  if (accessMode === 'disabled') {
    throw new ForbiddenError('Contributions and gift reservations are currently disabled by the host.');
  }

  if (isHost || isAdmin) {
    return { actorId: auth!.userId, actorName: auth!.name };
  }

  if (accessMode === 'invited_only') {
    if (!guestData) {
      throw new ForbiddenError(
        'This celebration only accepts reservations and contributions from approved invited guests.',
      );
    }
    if (!guestData.guest.canContribute) {
      throw new ForbiddenError('Contribution access is currently restricted for your invitation.');
    }
    return {
      actorId: auth?.userId || `guest:${guestData.guest.id}`,
      actorName: guestData.guest.fullName,
      guestRecordId: guestData.guest.id,
    };
  }

  // Open mode — require either signed-in user or verified guest session
  if (ev.visibility === 'private' && !guestData) {
    throw new ForbiddenError('Please verify your invitation to participate in this private celebration.');
  }
  if (auth) {
    return { actorId: auth.userId, actorName: auth.name, guestRecordId: guestData?.guest.id };
  }
  if (guestData) {
    return {
      actorId: `guest:${guestData.guest.id}`,
      actorName: guestData.guest.fullName,
      guestRecordId: guestData.guest.id,
    };
  }
  throw new ForbiddenError('Please sign in or verify your guest invitation to continue.');
}

export async function addWishlistItem(
  auth: AuthContext,
  eventId: string,
  input: {
    name: string;
    description?: string;
    category?: string;
    priority?: ItemPriority;
    quantity?: number;
    targetAmount?: number;
    fulfilmentMode: FulfilmentMode;
    imageUrl?: string;
    linkedListingId?: string;
    isDemo?: boolean;
  },
): Promise<WishlistItemRecord> {
  const { db } = getAdapters();
  const ev = await db.get<CelebrationRecord>(`EVENT#${eventId}`, 'DETAILS');
  if (!ev) throw new NotFoundError('Celebration not found.');
  if (ev.hostId !== auth.userId && !auth.roles.includes('admin')) {
    throw new ForbiddenError('Only the host can add items to this wishlist.');
  }
  if (input.fulfilmentMode === 'contribution' && (!input.targetAmount || input.targetAmount <= 0)) {
    throw new BadRequestError('A positive target amount is required for group contribution goals.');
  }

  const now = nowIso();
  const id = newId('itm');
  const record: WishlistItemRecord = {
    PK: `EVENT#${eventId}`,
    SK: `ITEM#${id}`,
    GSI1PK: 'ENTITY#ITEM',
    GSI1SK: `EVENT#${eventId}#${id}`,
    entityType: 'WishlistItem',
    id,
    eventId,
    hostId: ev.hostId,
    name: input.name,
    description: input.description || '',
    category: input.category || 'Home & Decor',
    priority: input.priority || 'medium',
    quantity: input.quantity || 1,
    targetAmount: input.targetAmount ? roundMoney(input.targetAmount) : undefined,
    contributedAmount: 0,
    fulfilmentMode: input.fulfilmentMode,
    imageUrl: input.imageUrl,
    status: 'available',
    linkedListingId: input.linkedListingId,
    reservationCount: 0,
    isDemo: input.isDemo,
    createdAt: now,
    updatedAt: now,
  };

  await db.put(record);
  return record;
}

export async function updateWishlistItem(
  auth: AuthContext,
  eventId: string,
  itemId: string,
  updates: Partial<{
    name: string;
    description: string;
    category: string;
    priority: ItemPriority;
    quantity: number;
    targetAmount: number;
    fulfilmentMode: FulfilmentMode;
    imageUrl: string;
    linkedListingId: string;
  }>,
): Promise<WishlistItemRecord> {
  const { db } = getAdapters();
  const existing = await db.get<WishlistItemRecord>(`EVENT#${eventId}`, `ITEM#${itemId}`);
  if (!existing) throw new NotFoundError('Wishlist item not found.');
  if (existing.hostId !== auth.userId && !auth.roles.includes('admin')) {
    throw new ForbiddenError('Only the host can edit this wishlist item.');
  }
  return db.update<WishlistItemRecord>(`EVENT#${eventId}`, `ITEM#${itemId}`, updates);
}

export async function deleteWishlistItem(
  auth: AuthContext,
  eventId: string,
  itemId: string,
): Promise<void> {
  const { db } = getAdapters();
  const existing = await db.get<WishlistItemRecord>(`EVENT#${eventId}`, `ITEM#${itemId}`);
  if (!existing) throw new NotFoundError('Wishlist item not found.');
  if (existing.hostId !== auth.userId && !auth.roles.includes('admin')) {
    throw new ForbiddenError('Only the host can delete this wishlist item.');
  }
  await db.delete(`EVENT#${eventId}`, `ITEM#${itemId}`);
}

export async function getItemReservations(eventId: string, itemId: string): Promise<ReservationRecord[]> {
  const { db } = getAdapters();
  const existing = await db.get<WishlistItemRecord>(`EVENT#${eventId}`, `ITEM#${itemId}`);
  if (!existing) throw new NotFoundError('Wishlist item not found.');
  return db.query<ReservationRecord>({
    pk: `ITEM#${itemId}`,
    skPrefix: 'RESERVATION#',
    scanForward: false,
  });
}

export async function getUserReservations(userId: string): Promise<ReservationRecord[]> {
  const { db } = getAdapters();
  return db.query<ReservationRecord>({
    indexName: 'GSI1',
    pk: `USER_RES#${userId}`,
    scanForward: false,
  });
}

/**
 * ATOMIC RESERVATION WORKFLOW
 * Uses db.transactWrite with conditional checks on BOTH the WishlistItem (status='available')
 * and (if fulfilling via marketplace) the MarketplaceListing (status='available').
 * Guarantees duplicate reservation prevention even under concurrent requests!
 */
export async function reserveWishlistItem(
  auth: AuthContext | null,
  eventId: string,
  itemId: string,
  input: {
    linkedListingId?: string;
    note?: string;
    ttlHours?: number;
    guestAccessToken?: string;
  },
): Promise<{ reservation: ReservationRecord; item: WishlistItemRecord }> {
  const { db } = getAdapters();
  const cfg = getConfig();
  const ev = await db.get<CelebrationRecord>(`EVENT#${eventId}`, 'DETAILS');
  if (!ev) throw new NotFoundError('Celebration not found.');

  const actor = await resolveActorForCelebration(ev, auth, input.guestAccessToken);

  const item = await db.get<WishlistItemRecord>(`EVENT#${eventId}`, `ITEM#${itemId}`);
  if (!item) throw new NotFoundError('Wishlist item not found.');

  if (item.fulfilmentMode === 'contribution') {
    throw new BadRequestError(
      'This is a group contribution goal. Please make a contribution instead of reserving it.',
    );
  }

  let listing: MarketplaceListingRecord | null = null;
  if (input.linkedListingId) {
    listing = await db.get<MarketplaceListingRecord>(`LISTING#${input.linkedListingId}`, 'DETAILS');
    if (!listing) throw new NotFoundError('Selected marketplace listing not found.');
    if (listing.status !== 'available') {
      throw new ConflictError('This marketplace listing is no longer available.');
    }
  }

  const ttlHours = input.ttlHours || cfg.reservationTtlHours;
  const now = nowIso();
  const expiresAt = new Date(Date.now() + ttlHours * 3600 * 1000).toISOString();
  const reservationId = newId('res');

  const reservation: ReservationRecord = {
    PK: `ITEM#${itemId}`,
    SK: `RESERVATION#${reservationId}`,
    GSI1PK: `USER_RES#${actor.actorId}`,
    GSI1SK: `CREATED#${now}#${reservationId}`,
    GSI2PK: 'ENTITY#RESERVATION',
    GSI2SK: `STATUS#active#${expiresAt}`,
    entityType: 'Reservation',
    id: reservationId,
    eventId,
    eventTitle: ev.title,
    itemId,
    itemName: item.name,
    guestId: actor.actorId,
    guestName: actor.actorName,
    linkedListingId: listing?.id,
    note: input.note,
    status: 'active',
    expiresAt,
    createdAt: now,
    updatedAt: now,
  };

  const ops: TransactOperation[] = [
    {
      type: 'update',
      PK: `EVENT#${eventId}`,
      SK: `ITEM#${itemId}`,
      updates: {
        status: listing ? 'fulfilled' : 'reserved',
        reservedBy: actor.actorId,
        reservedByName: actor.actorName,
        activeReservationId: reservationId,
        linkedListingId: listing?.id ?? item.linkedListingId,
      },
      increments: { reservationCount: 1 },
      condition: {
        mustExist: true,
        equals: { status: 'available' },
        errorMessage: 'Sorry! This gift has already been reserved or fulfilled by someone else.',
      },
    },
    {
      type: 'put',
      item: (listing ? { ...reservation, status: 'fulfilled' as const, fulfilledAt: now } : reservation) as ReservationRecord,
      condition: { mustNotExist: true, errorMessage: 'Reservation conflict. Please retry.' },
    },
  ];

  if (listing) {
    ops.push({
      type: 'update',
      PK: `LISTING#${listing.id}`,
      SK: 'DETAILS',
      updates: {
        status: 'sold',
        reservedBy: actor.actorId,
        reservedByName: actor.actorName,
        reservedForEventId: eventId,
        reservedForItemId: itemId,
      },
      condition: {
        mustExist: true,
        equals: { status: 'available' },
        errorMessage: 'This marketplace listing was just claimed by someone else.',
      },
    });
  }

  await db.transactWrite(ops);

  if (actor.guestRecordId) {
    try {
      await db.update(
        `EVENT#${eventId}`,
        `GUEST#${actor.guestRecordId}`,
        {},
        undefined,
        { reservationCount: 1 },
      );
    } catch {
      // non-fatal metric update
    }
  }

  const updatedItem = (await db.get<WishlistItemRecord>(`EVENT#${eventId}`, `ITEM#${itemId}`))!;
  const savedReservation = (await db.get<ReservationRecord>(`ITEM#${itemId}`, `RESERVATION#${reservationId}`))!;

  await createNotification({
    userId: ev.hostId,
    type: 'reservation_created',
    title: listing ? 'Wishlist gift fulfilled via marketplace!' : 'Gift reserved on your wishlist',
    message: `${actor.actorName} ${listing ? 'fulfilled' : 'reserved'} "${item.name}" for ${ev.title}.`,
    link: `/celebrations/${ev.slug}`,
  });

  if (listing && listing.sellerId !== actor.actorId) {
    await createNotification({
      userId: listing.sellerId,
      type: 'listing_sold',
      title: 'Your listing fulfilled a celebration wish!',
      message: `${actor.actorName} claimed "${listing.title}" for ${ev.title}.`,
      link: `/marketplace/${listing.id}`,
    });
  }

  return { reservation: savedReservation, item: updatedItem };
}

export async function releaseReservation(
  auth: AuthContext,
  eventId: string,
  itemId: string,
  reservationId: string,
): Promise<{ reservation: ReservationRecord; item: WishlistItemRecord }> {
  const { db } = getAdapters();
  const ev = await db.get<CelebrationRecord>(`EVENT#${eventId}`, 'DETAILS');
  if (!ev) throw new NotFoundError('Celebration not found.');

  const res = await db.get<ReservationRecord>(`ITEM#${itemId}`, `RESERVATION#${reservationId}`);
  if (!res) throw new NotFoundError('Reservation not found.');

  const canRelease =
    res.guestId === auth.userId || ev.hostId === auth.userId || auth.roles.includes('admin');
  if (!canRelease) {
    throw new ForbiddenError('Only the reserving guest, host, or admin can release this reservation.');
  }
  if (res.status !== 'active') {
    throw new ConflictError(`Cannot release reservation with status "${res.status}".`);
  }

  const now = nowIso();
  const ops: TransactOperation[] = [
    {
      type: 'update',
      PK: `ITEM#${itemId}`,
      SK: `RESERVATION#${reservationId}`,
      updates: {
        status: 'cancelled',
        cancelledAt: now,
        GSI2SK: `STATUS#cancelled#${res.expiresAt}`,
      },
      condition: {
        mustExist: true,
        equals: { status: 'active' },
        errorMessage: 'Reservation is no longer active.',
      },
    },
    {
      type: 'update',
      PK: `EVENT#${eventId}`,
      SK: `ITEM#${itemId}`,
      updates: {
        status: 'available',
        reservedBy: undefined,
        reservedByName: undefined,
        activeReservationId: undefined,
      },
      condition: {
        mustExist: true,
        equals: { activeReservationId: reservationId },
        errorMessage: 'This wishlist item is not currently held by this reservation.',
      },
    },
  ];

  await db.transactWrite(ops);

  const updatedItem = (await db.get<WishlistItemRecord>(`EVENT#${eventId}`, `ITEM#${itemId}`))!;
  const updatedRes = (await db.get<ReservationRecord>(`ITEM#${itemId}`, `RESERVATION#${reservationId}`))!;

  await createNotification({
    userId: ev.hostId,
    type: 'reservation_released',
    title: 'Gift reservation released',
    message: `"${res.itemName}" on ${ev.title} is available again.`,
    link: `/celebrations/${ev.slug}`,
  });

  return { reservation: updatedRes, item: updatedItem };
}

export async function expireOverdueReservations(): Promise<{ expiredCount: number }> {
  const { db } = getAdapters();
  const all = await db.scanByEntity<ReservationRecord>('Reservation');
  const nowMs = Date.now();
  let expiredCount = 0;

  for (const res of all) {
    if (res.status !== 'active') continue;
    if (new Date(res.expiresAt).getTime() > nowMs) continue;

    try {
      await db.transactWrite([
        {
          type: 'update',
          PK: res.PK,
          SK: res.SK,
          updates: {
            status: 'expired',
            GSI2SK: `STATUS#expired#${res.expiresAt}`,
          },
          condition: { equals: { status: 'active' } },
        },
        {
          type: 'update',
          PK: `EVENT#${res.eventId}`,
          SK: `ITEM#${res.itemId}`,
          updates: {
            status: 'available',
            reservedBy: undefined,
            reservedByName: undefined,
            activeReservationId: undefined,
          },
          condition: { equals: { activeReservationId: res.id } },
        },
      ]);
      expiredCount++;
    } catch {
      // Skip if state concurrently changed
    }
  }
  return { expiredCount };
}

/**
 * ATOMIC SIMULATED GROUP CONTRIBUTION
 * Includes idempotency protection and prevents exceeding goal target.
 */
export async function createContribution(
  auth: AuthContext | null,
  eventId: string,
  itemId: string,
  input: {
    amount: number;
    message?: string;
    idempotencyKey?: string;
    guestAccessToken?: string;
  },
): Promise<{ contribution: ContributionRecord; item: WishlistItemRecord; duplicate: boolean }> {
  const { db } = getAdapters();
  const amount = roundMoney(input.amount);
  if (amount <= 0) {
    throw new BadRequestError('Contribution amount must be greater than zero.');
  }

  const idemKey = input.idempotencyKey?.trim();
  if (idemKey) {
    const existingIdem = await db.get<IdempotencyRecord>(`IDEMP#${idemKey}`, 'CONTRIBUTION');
    if (existingIdem) {
      return { ...(existingIdem.response as { contribution: ContributionRecord; item: WishlistItemRecord }), duplicate: true };
    }
  }

  const ev = await db.get<CelebrationRecord>(`EVENT#${eventId}`, 'DETAILS');
  if (!ev) throw new NotFoundError('Celebration not found.');

  const actor = await resolveActorForCelebration(ev, auth, input.guestAccessToken);

  const item = await db.get<WishlistItemRecord>(`EVENT#${eventId}`, `ITEM#${itemId}`);
  if (!item) throw new NotFoundError('Wishlist item not found.');
  if (item.fulfilmentMode !== 'contribution' || !item.targetAmount) {
    throw new BadRequestError('This wishlist item is not configured as a group contribution goal.');
  }

  const currentTotal = roundMoney(item.contributedAmount || 0);
  const target = roundMoney(item.targetAmount);
  const remaining = roundMoney(target - currentTotal);
  if (remaining <= 0) {
    throw new ConflictError('This contribution goal is already fully funded.');
  }
  if (amount > remaining) {
    throw new ConflictError(`Contribution exceeds remaining goal target (₹${remaining.toFixed(2)} left).`);
  }

  const newTotal = roundMoney(currentTotal + amount);
  const nextStatus = newTotal >= target ? 'funded' : 'partially_funded';
  const now = nowIso();
  const contributionId = newId('cnt');

  const contribution: ContributionRecord = {
    PK: `GOAL#${itemId}`,
    SK: `CONTRIBUTION#${contributionId}`,
    GSI1PK: `USER_CONTRIB#${actor.actorId}`,
    GSI1SK: `CREATED#${now}#${contributionId}`,
    GSI2PK: 'ENTITY#CONTRIBUTION',
    GSI2SK: `EVENT#${eventId}#${contributionId}`,
    entityType: 'Contribution',
    id: contributionId,
    eventId,
    eventTitle: ev.title,
    itemId,
    itemName: item.name,
    contributorId: actor.actorId,
    contributorName: actor.actorName,
    amount,
    message: input.message,
    idempotencyKey: idemKey || `auto_${contributionId}`,
    status: 'completed',
    simulated: true,
    createdAt: now,
    updatedAt: now,
  };

  const ops: TransactOperation[] = [
    {
      type: 'update',
      PK: `EVENT#${eventId}`,
      SK: `ITEM#${itemId}`,
      updates: {
        status: nextStatus,
        contributedAmount: newTotal,
      },
      condition: {
        mustExist: true,
        equals: { contributedAmount: item.contributedAmount },
        errorMessage: 'Goal total changed concurrently. Please try again.',
      },
    },
    {
      type: 'put',
      item: contribution,
      condition: { mustNotExist: true },
    },
  ];

  if (idemKey) {
    const idemRecord: IdempotencyRecord = {
      PK: `IDEMP#${idemKey}`,
      SK: 'CONTRIBUTION',
      entityType: 'Idempotency',
      key: idemKey,
      response: { contribution, item: { ...item, contributedAmount: newTotal, status: nextStatus } },
      ttl: Math.floor(Date.now() / 1000) + 7 * 24 * 3600,
      createdAt: now,
      updatedAt: now,
    };
    ops.push({
      type: 'put',
      item: idemRecord,
      condition: { mustNotExist: true, errorMessage: 'Duplicate contribution request detected.' },
    });
  }

  await db.transactWrite(ops);

  if (actor.guestRecordId) {
    try {
      await db.update(
        `EVENT#${eventId}`,
        `GUEST#${actor.guestRecordId}`,
        {},
        undefined,
        { contributionCount: 1, contributedTotal: amount },
      );
    } catch {
      // non-fatal metric update
    }
  }

  const updatedItem = (await db.get<WishlistItemRecord>(`EVENT#${eventId}`, `ITEM#${itemId}`))!;

  await createNotification({
    userId: ev.hostId,
    type: 'contribution_received',
    title: `Simulated contribution of ₹${amount.toLocaleString('en-IN')}`,
    message: `${actor.actorName} contributed toward "${item.name}" for ${ev.title} (${Math.round((newTotal / target) * 100)}% funded).`,
    link: `/celebrations/${ev.slug}`,
  });

  return { contribution, item: updatedItem, duplicate: false };
}

export async function getUserContributions(userId: string): Promise<ContributionRecord[]> {
  const { db } = getAdapters();
  return db.query<ContributionRecord>({
    indexName: 'GSI1',
    pk: `USER_CONTRIB#${userId}`,
    scanForward: false,
  });
}

export async function getItemContributions(itemId: string): Promise<ContributionRecord[]> {
  const { db } = getAdapters();
  return db.query<ContributionRecord>({
    pk: `GOAL#${itemId}`,
    skPrefix: 'CONTRIBUTION#',
    scanForward: false,
  });
}
