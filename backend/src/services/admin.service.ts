import { getAdapters } from '../adapters/index.js';
import type {
  CelebrationRecord,
  ContributionRecord,
  DeliveryRecord,
  MarketplaceListingRecord,
  ReportRecord,
  ReservationRecord,
  UserRecord,
  WishlistItemRecord,
} from '../types/models.js';
import { ForbiddenError, NotFoundError } from '../utils/errors.js';
import type { AuthContext } from '../utils/http.js';
import { newId, nowIso, roundMoney } from '../utils/id.js';
import { toPublicUser } from './auth.service.js';
import { createNotification } from './notification.service.js';

export async function getPublicStats() {
  const { db } = getAdapters();
  const [celebrations, items, listings, deliveries, contributions] = await Promise.all([
    db.scanByEntity<CelebrationRecord>('Celebration'),
    db.scanByEntity<WishlistItemRecord>('WishlistItem'),
    db.scanByEntity<MarketplaceListingRecord>('MarketplaceListing'),
    db.scanByEntity<DeliveryRecord>('Delivery'),
    db.scanByEntity<ContributionRecord>('Contribution'),
  ]);

  const activeCelebrations = celebrations.filter((c) => c.visibility === 'public' && c.status !== 'archived').length;
  const giftsProtected = items.filter((i) => i.status === 'reserved' || i.status === 'fulfilled').length;
  const preOwnedListings = listings.filter((l) => l.condition !== 'brand_new' && l.status !== 'archived').length;
  const totalSimulatedContributions = roundMoney(contributions.reduce((s, c) => s + (c.amount || 0), 0));

  return {
    activeCelebrations,
    totalWishlistItems: items.length,
    giftsProtected,
    availableListings: listings.filter((l) => l.status === 'available').length,
    preOwnedListings,
    completedDeliveries: deliveries.filter((d) => d.status === 'delivered').length,
    totalSimulatedContributions,
  };
}

export async function getAdminOverview(auth: AuthContext) {
  if (!auth.roles.includes('admin')) {
    throw new ForbiddenError('Administrator privileges are required.');
  }
  const { db } = getAdapters();
  const [users, celebrations, items, reservations, contributions, listings, deliveries, reports] =
    await Promise.all([
      db.scanByEntity<UserRecord>('User'),
      db.scanByEntity<CelebrationRecord>('Celebration'),
      db.scanByEntity<WishlistItemRecord>('WishlistItem'),
      db.scanByEntity<ReservationRecord>('Reservation'),
      db.scanByEntity<ContributionRecord>('Contribution'),
      db.scanByEntity<MarketplaceListingRecord>('MarketplaceListing'),
      db.scanByEntity<DeliveryRecord>('Delivery'),
      db.scanByEntity<ReportRecord>('Report'),
    ]);

  const stats = {
    totalUsers: users.length,
    totalCelebrations: celebrations.length,
    activeCelebrations: celebrations.filter((c) => c.status === 'active').length,
    totalWishlistItems: items.length,
    totalListings: listings.length,
    availableListings: listings.filter((l) => l.status === 'available').length,
    soldListings: listings.filter((l) => l.status === 'sold').length,
    relistedItems: listings.reduce((s, l) => s + (l.relistedCount || 0), 0),
    reservations: {
      total: reservations.length,
      active: reservations.filter((r) => r.status === 'active').length,
      fulfilled: reservations.filter((r) => r.status === 'fulfilled').length,
      cancelled: reservations.filter((r) => r.status === 'cancelled').length,
      expired: reservations.filter((r) => r.status === 'expired').length,
    },
    contributions: {
      count: contributions.length,
      totalSimulatedAmount: roundMoney(contributions.reduce((s, c) => s + (c.amount || 0), 0)),
    },
    deliveries: {
      total: deliveries.length,
      requested: deliveries.filter((d) => d.status === 'requested').length,
      accepted: deliveries.filter((d) => d.status === 'accepted').length,
      pickedUp: deliveries.filter((d) => d.status === 'picked_up').length,
      delivered: deliveries.filter((d) => d.status === 'delivered').length,
      totalSimulatedFees: roundMoney(
        deliveries.filter((d) => d.status === 'delivered').reduce((s, d) => s + (d.deliveryFee || 0), 0),
      ),
    },
    openReports: reports.filter((r) => r.status === 'open').length,
  };

  return {
    stats,
    users: users.map(toPublicUser).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    celebrations: celebrations.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    listings: listings.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    reports: reports.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    recentDeliveries: deliveries.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 20),
    recentContributions: contributions.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 20),
  };
}

export async function createReport(
  auth: AuthContext,
  input: {
    targetType: 'listing' | 'celebration' | 'user';
    targetId: string;
    reason: string;
    details?: string;
  },
): Promise<ReportRecord> {
  const { db } = getAdapters();
  let targetTitle = input.targetId;

  if (input.targetType === 'listing') {
    const l = await db.get<MarketplaceListingRecord>(`LISTING#${input.targetId}`, 'DETAILS');
    if (!l) throw new NotFoundError('Reported listing not found.');
    targetTitle = l.title;
  } else if (input.targetType === 'celebration') {
    const c = await db.get<CelebrationRecord>(`EVENT#${input.targetId}`, 'DETAILS');
    if (!c) throw new NotFoundError('Reported celebration not found.');
    targetTitle = c.title;
  } else {
    const u = await db.get<UserRecord>(`USER#${input.targetId}`, 'PROFILE');
    if (!u) throw new NotFoundError('Reported user not found.');
    targetTitle = u.name;
  }

  const now = nowIso();
  const id = newId('rpt');
  const record: ReportRecord = {
    PK: `REPORT#${id}`,
    SK: 'DETAILS',
    GSI1PK: 'ENTITY#REPORT',
    GSI1SK: `STATUS#open#${now}`,
    entityType: 'Report',
    id,
    reporterId: auth.userId,
    reporterName: auth.name,
    targetType: input.targetType,
    targetId: input.targetId,
    targetTitle,
    reason: input.reason,
    details: input.details,
    status: 'open',
    createdAt: now,
    updatedAt: now,
  };
  await db.put(record);
  return record;
}

export async function resolveReport(
  auth: AuthContext,
  reportId: string,
  input: { status: 'resolved' | 'dismissed'; adminNote?: string; archiveTarget?: boolean },
): Promise<ReportRecord> {
  if (!auth.roles.includes('admin')) {
    throw new ForbiddenError('Administrator privileges are required.');
  }
  const { db } = getAdapters();
  const existing = await db.get<ReportRecord>(`REPORT#${reportId}`, 'DETAILS');
  if (!existing) throw new NotFoundError('Report not found.');

  if (input.archiveTarget) {
    if (existing.targetType === 'listing') {
      await db.update(`LISTING#${existing.targetId}`, 'DETAILS', { status: 'archived' });
    } else if (existing.targetType === 'celebration') {
      await db.update(`EVENT#${existing.targetId}`, 'DETAILS', { status: 'archived' });
    }
  }

  const now = nowIso();
  const updated = await db.update<ReportRecord>(`REPORT#${reportId}`, 'DETAILS', {
    status: input.status,
    adminNote: input.adminNote,
    resolvedBy: auth.userId,
    resolvedAt: now,
    GSI1SK: `STATUS#${input.status}#${existing.createdAt}`,
  });

  await createNotification({
    userId: existing.reporterId,
    type: 'report_updated',
    title: `Report ${input.status}`,
    message: `Your report on "${existing.targetTitle}" has been marked ${input.status}.${input.adminNote ? ` Note: ${input.adminNote}` : ''}`,
    link: '/admin',
  });

  return updated;
}
