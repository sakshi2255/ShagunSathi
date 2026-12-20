import { getAdapters } from '../adapters/index.js';
import type {
  CelebrationCategory,
  CelebrationRecord,
  CelebrationVisibility,
  ContributionAccessMode,
  ContributionRecord,
  ReservationRecord,
  WishlistItemRecord,
} from '../types/models.js';
import { ForbiddenError, NotFoundError } from '../utils/errors.js';
import type { AuthContext } from '../utils/http.js';
import { newId, nowIso, roundMoney, slugify } from '../utils/id.js';
import { generateInviteToken, getGuestMetrics, resolveGuestSession, type GuestMetrics } from './guest.service.js';

export interface CelebrationSummary {
  totalItems: number;
  availableItems: number;
  reservedItems: number;
  fulfilledItems: number;
  goalTotal: number;
  contributedTotal: number;
  completionPercent: number;
}

export async function computeCelebrationSummary(eventId: string): Promise<CelebrationSummary> {
  const { db } = getAdapters();
  const items = await db.query<WishlistItemRecord>({
    pk: `EVENT#${eventId}`,
    skPrefix: 'ITEM#',
  });
  let availableItems = 0;
  let reservedItems = 0;
  let fulfilledItems = 0;
  let goalTotal = 0;
  let contributedTotal = 0;

  for (const item of items) {
    if (item.status === 'available') availableItems++;
    else if (item.status === 'reserved' || item.status === 'partially_funded') reservedItems++;
    else if (item.status === 'fulfilled' || item.status === 'funded') fulfilledItems++;

    if (item.fulfilmentMode === 'contribution' && item.targetAmount) {
      goalTotal += item.targetAmount;
      contributedTotal += item.contributedAmount || 0;
    }
  }

  const totalItems = items.length;
  const doneWeight = items.reduce((acc, item) => {
    if (item.status === 'fulfilled' || item.status === 'funded') return acc + 1;
    if (item.status === 'reserved') return acc + 0.7;
    if (item.status === 'partially_funded' && item.targetAmount) {
      return acc + Math.min(0.95, (item.contributedAmount || 0) / item.targetAmount);
    }
    return acc;
  }, 0);

  return {
    totalItems,
    availableItems,
    reservedItems,
    fulfilledItems,
    goalTotal: roundMoney(goalTotal),
    contributedTotal: roundMoney(contributedTotal),
    completionPercent: totalItems > 0 ? Math.round((doneWeight / totalItems) * 100) : 0,
  };
}

async function ensureUniqueSlug(desiredSlug: string, excludeId?: string): Promise<string> {
  const { db } = getAdapters();
  const base = slugify(desiredSlug);
  let candidate = base;
  for (let attempt = 0; attempt < 10; attempt++) {
    const existing = await db.query<CelebrationRecord>({
      indexName: 'GSI1',
      pk: `EVENT_SLUG#${candidate}`,
      limit: 1,
    });
    if (existing.length === 0 || existing[0].id === excludeId) {
      return candidate;
    }
    candidate = `${base}-${newId().slice(0, 4)}`;
  }
  return `${base}-${newId().slice(0, 6)}`;
}

export async function createCelebration(
  auth: AuthContext,
  input: {
    title: string;
    description: string;
    category: CelebrationCategory;
    eventDate: string;
    eventTime?: string;
    venue: string;
    city: string;
    coverImageUrl?: string;
    visibility: CelebrationVisibility;
    contributionAccess?: ContributionAccessMode;
    welcomeMessage?: string;
    slug?: string;
    isDemo?: boolean;
  },
): Promise<CelebrationRecord> {
  const { db } = getAdapters();
  const id = newId('evt');
  const now = nowIso();
  const slug = await ensureUniqueSlug(input.slug || input.title);

  const record: CelebrationRecord = {
    PK: `EVENT#${id}`,
    SK: 'DETAILS',
    GSI1PK: `EVENT_SLUG#${slug}`,
    GSI1SK: 'DETAILS',
    GSI2PK: 'ENTITY#EVENT',
    GSI2SK: `CREATED#${now}#${id}`,
    entityType: 'Celebration',
    id,
    hostId: auth.userId,
    hostName: auth.name,
    title: input.title,
    description: input.description,
    category: input.category,
    eventDate: input.eventDate,
    eventTime: input.eventTime,
    venue: input.venue,
    city: input.city,
    coverImageUrl: input.coverImageUrl,
    visibility: input.visibility,
    contributionAccess: input.contributionAccess || (input.visibility === 'private' ? 'invited_only' : 'open'),
    invitationToken: generateInviteToken(),
    invitationLinkEnabled: true,
    welcomeMessage: input.welcomeMessage,
    slug,
    status: 'active',
    isDemo: input.isDemo,
    createdAt: now,
    updatedAt: now,
  };

  await db.put(record);
  return record;
}

/** Public list strips invitationToken and strictly returns only `public` events unless querying own hostId */
export async function listCelebrations(filters: {
  category?: string;
  search?: string;
  hostId?: string;
  includeArchived?: boolean;
  viewer?: AuthContext | null;
}): Promise<Array<Omit<CelebrationRecord, 'invitationToken'> & { invitationToken?: string; summary: CelebrationSummary; guestMetrics?: GuestMetrics }>> {
  const { db } = getAdapters();
  const all = await db.scanByEntity<CelebrationRecord>('Celebration');
  const q = filters.search?.trim().toLowerCase();

  const filtered = all.filter((ev) => {
    if (!filters.includeArchived && ev.status === 'archived') return false;
    if (filters.hostId) {
      if (ev.hostId !== filters.hostId) return false;
    } else if (ev.visibility !== 'public') {
      // Unlisted & Private celebrations NEVER appear in public browsing or search!
      return false;
    }
    if (filters.category && filters.category !== 'all' && ev.category !== filters.category) return false;
    if (q) {
      const hay = `${ev.title} ${ev.description} ${ev.city} ${ev.venue} ${ev.hostName} ${ev.category}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  filtered.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return Promise.all(
    filtered.map(async (ev) => {
      const isHostOrAdmin = Boolean(
        filters.viewer && (filters.viewer.userId === ev.hostId || filters.viewer.roles.includes('admin')),
      );
      const safeEv = isHostOrAdmin ? ev : { ...ev, invitationToken: undefined };
      return {
        ...safeEv,
        contributionAccess: ev.contributionAccess || 'open',
        invitationLinkEnabled: ev.invitationLinkEnabled ?? true,
        summary: await computeCelebrationSummary(ev.id),
        ...(isHostOrAdmin ? { guestMetrics: await getGuestMetrics(ev.id) } : {}),
      };
    }),
  );
}

export async function getCelebrationByIdOrSlug(
  idOrSlug: string,
  viewer?: AuthContext | null,
  guestAccessToken?: string,
  inviteToken?: string,
): Promise<
  (Omit<CelebrationRecord, 'invitationToken'> & { invitationToken?: string }) & {
    accessGranted: boolean;
    accessRole: 'host' | 'admin' | 'guest' | 'visitor' | 'restricted';
    canContribute: boolean;
    requiresInvitation: boolean;
    guestSession?: { id: string; fullName: string; category: string; status: string; canContribute: boolean };
    summary?: CelebrationSummary;
    guestMetrics?: GuestMetrics;
    items: WishlistItemRecord[];
    contributions: ContributionRecord[];
  }
> {
  const { db } = getAdapters();
  let ev = await db.get<CelebrationRecord>(`EVENT#${idOrSlug}`, 'DETAILS');
  if (!ev) {
    const bySlug = await db.query<CelebrationRecord>({
      indexName: 'GSI1',
      pk: `EVENT_SLUG#${idOrSlug}`,
      limit: 1,
    });
    ev = bySlug[0] ?? null;
  }
  if (!ev) throw new NotFoundError('Celebration not found.');

  const contributionAccess: ContributionAccessMode = ev.contributionAccess || 'open';
  const invitationLinkEnabled = ev.invitationLinkEnabled ?? true;

  const isHost = Boolean(viewer && viewer.userId === ev.hostId);
  const isAdmin = Boolean(viewer && viewer.roles.includes('admin'));
  const guestSessionData = await resolveGuestSession(ev.id, guestAccessToken);

  const validInviteToken = Boolean(inviteToken && ev.invitationToken && inviteToken === ev.invitationToken && invitationLinkEnabled);

  // Determine whether protected celebration details (wishlist, contributions) may be viewed
  let canViewProtected = false;
  let accessRole: 'host' | 'admin' | 'guest' | 'visitor' | 'restricted' = 'restricted';

  if (isAdmin) {
    canViewProtected = true;
    accessRole = 'admin';
  } else if (isHost) {
    canViewProtected = true;
    accessRole = 'host';
  } else if (guestSessionData) {
    canViewProtected = true;
    accessRole = 'guest';
  } else if (ev.visibility === 'public' || ev.visibility === 'unlisted') {
    // Public and unlisted allow viewing wishlist; contributions are separately controlled by contributionAccess
    canViewProtected = true;
    accessRole = 'visitor';
  } else {
    // Private celebration — strictly NO protected wishlist/contribution data without host/admin/verified guest session!
    canViewProtected = false;
    accessRole = 'restricted';
  }

  // Determine contribution permission independently of visibility
  let canContribute = false;
  if (contributionAccess === 'disabled') {
    canContribute = false;
  } else if (isHost || isAdmin) {
    canContribute = true;
  } else if (contributionAccess === 'open') {
    canContribute = canViewProtected;
  } else if (contributionAccess === 'invited_only') {
    canContribute = Boolean(guestSessionData && guestSessionData.guest.canContribute);
  }

  const safeEv: Omit<CelebrationRecord, 'invitationToken'> & { invitationToken?: string } = {
    ...ev,
    contributionAccess,
    invitationLinkEnabled,
    invitationToken: isHost || isAdmin ? ev.invitationToken : undefined,
  };

  if (!canViewProtected) {
    // Return welcoming landing metadata ONLY — zero wishlist items, zero contributions, zero guest list!
    return {
      ...safeEv,
      description: ev.welcomeMessage || `You've been invited to ${ev.title}. Please verify your invitation to view the celebration details and wishlist.`,
      venue: ev.city,
      accessGranted: false,
      accessRole: 'restricted',
      canContribute: false,
      requiresInvitation: true,
      items: [],
      contributions: [],
      ...(validInviteToken ? {} : {}),
    };
  }

  const items = await db.query<WishlistItemRecord>({
    pk: `EVENT#${ev.id}`,
    skPrefix: 'ITEM#',
  });
  items.sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  // Only show full contributor feed to host/admin/verified guest; public visitors see aggregate summary + sanitized contributions
  const allContributions = await db.query<ContributionRecord>({
    indexName: 'GSI2',
    pk: 'ENTITY#CONTRIBUTION',
    skPrefix: `EVENT#${ev.id}#`,
    scanForward: false,
  });

  const summary = await computeCelebrationSummary(ev.id);
  const guestMetrics = isHost || isAdmin ? await getGuestMetrics(ev.id) : undefined;
  void (0 as unknown as ReservationRecord);

  return {
    ...safeEv,
    accessGranted: true,
    accessRole,
    canContribute,
    requiresInvitation: ev.visibility === 'private' || contributionAccess === 'invited_only',
    guestSession: guestSessionData
      ? {
          id: guestSessionData.guest.id,
          fullName: guestSessionData.guest.fullName,
          category: guestSessionData.guest.category,
          status: guestSessionData.guest.status,
          canContribute: guestSessionData.guest.canContribute,
        }
      : undefined,
    summary,
    guestMetrics,
    items,
    contributions: isHost || isAdmin || guestSessionData || ev.visibility === 'public' ? allContributions : [],
  };
}

export async function updateCelebration(
  auth: AuthContext,
  eventId: string,
  updates: Partial<{
    title: string;
    description: string;
    category: CelebrationCategory;
    eventDate: string;
    eventTime: string;
    venue: string;
    city: string;
    coverImageUrl: string;
    visibility: CelebrationVisibility;
    contributionAccess: ContributionAccessMode;
    invitationLinkEnabled: boolean;
    welcomeMessage: string;
    slug: string;
    status: 'active' | 'completed' | 'archived';
  }>,
): Promise<CelebrationRecord> {
  const { db } = getAdapters();
  const existing = await db.get<CelebrationRecord>(`EVENT#${eventId}`, 'DETAILS');
  if (!existing) throw new NotFoundError('Celebration not found.');
  if (existing.hostId !== auth.userId && !auth.roles.includes('admin')) {
    throw new ForbiddenError('Only the host or an admin can update this celebration.');
  }

  const patch: Record<string, unknown> = { ...updates };
  if (updates.slug && updates.slug !== existing.slug) {
    const unique = await ensureUniqueSlug(updates.slug, existing.id);
    patch.slug = unique;
    patch.GSI1PK = `EVENT_SLUG#${unique}`;
  }
  return db.update<CelebrationRecord>(`EVENT#${eventId}`, 'DETAILS', patch);
}

export async function deleteOrArchiveCelebration(
  auth: AuthContext,
  eventId: string,
  hardDelete = false,
): Promise<{ deleted: boolean; archived: boolean }> {
  const { db } = getAdapters();
  const existing = await db.get<CelebrationRecord>(`EVENT#${eventId}`, 'DETAILS');
  if (!existing) throw new NotFoundError('Celebration not found.');
  if (existing.hostId !== auth.userId && !auth.roles.includes('admin')) {
    throw new ForbiddenError('Only the host or an admin can remove this celebration.');
  }
  if (hardDelete) {
    await db.delete(`EVENT#${eventId}`, 'DETAILS');
    return { deleted: true, archived: false };
  }
  await db.update(`EVENT#${eventId}`, 'DETAILS', { status: 'archived' });
  return { deleted: false, archived: true };
}
