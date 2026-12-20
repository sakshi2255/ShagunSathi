import crypto from 'node:crypto';
import { getAdapters } from '../adapters/index.js';
import type {
  AccessRequestRecord,
  CelebrationAccessSessionRecord,
  CelebrationRecord,
  CelebrationVisibility,
  ContributionAccessMode,
  ContributionRecord,
  GuestCategory,
  GuestRecord,
  GuestStatus,
} from '../types/models.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import type { AuthContext } from '../utils/http.js';
import { newId, nowIso, roundMoney } from '../utils/id.js';
import { createNotification } from './notification.service.js';

export function normalizeEmail(email?: string | null): string | undefined {
  if (!email) return undefined;
  const trimmed = email.trim().toLowerCase();
  return trimmed || undefined;
}

export function normalizePhone(phone?: string | null): string | undefined {
  if (!phone) return undefined;
  const digits = phone.replace(/\D/g, '');
  if (!digits) return undefined;
  // Normalize Indian 10-digit mobile numbers consistently (keep last 10 if prefixed with 91)
  if (digits.length > 10 && digits.startsWith('91')) return digits.slice(-10);
  return digits;
}

export function hashAccessToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateInviteToken(): string {
  return crypto.randomBytes(18).toString('base64url');
}

function assertHostOrAdmin(ev: CelebrationRecord, auth: AuthContext): void {
  if (ev.hostId !== auth.userId && !auth.roles.includes('admin')) {
    throw new ForbiddenError('Only the host or an administrator can manage this celebration.');
  }
}

async function getEventOrThrow(eventId: string): Promise<CelebrationRecord> {
  const ev = await getAdapters().db.get<CelebrationRecord>(`EVENT#${eventId}`, 'DETAILS');
  if (!ev) throw new NotFoundError('Celebration not found.');
  return ev;
}

function isGuestApproved(g: GuestRecord): boolean {
  return g.status === 'invited' || g.status === 'accepted' || g.status === 'approved';
}

export interface GuestMetrics {
  totalInvited: number;
  accessedCount: number;
  pendingInvitations: number;
  approvedGuests: number;
  pendingAccessRequests: number;
  rejectedCount: number;
  contributedGuestCount: number;
}

export async function getGuestMetrics(eventId: string): Promise<GuestMetrics> {
  const { db } = getAdapters();
  const [guests, requests] = await Promise.all([
    db.query<GuestRecord>({ pk: `EVENT#${eventId}`, skPrefix: 'GUEST#' }),
    db.query<AccessRequestRecord>({ pk: `EVENT#${eventId}`, skPrefix: 'ACCESSREQ#' }),
  ]);
  return {
    totalInvited: guests.length,
    accessedCount: guests.filter((g) => g.hasAccessed).length,
    pendingInvitations: guests.filter((g) => g.status === 'pending' || g.status === 'access_requested').length,
    approvedGuests: guests.filter((g) => isGuestApproved(g)).length,
    pendingAccessRequests: requests.filter((r) => r.status === 'pending').length,
    rejectedCount: guests.filter((g) => g.status === 'rejected').length,
    contributedGuestCount: guests.filter((g) => g.contributionCount > 0).length,
  };
}

export async function addGuest(
  auth: AuthContext,
  eventId: string,
  input: {
    fullName: string;
    email?: string;
    phone?: string;
    category?: GuestCategory;
    status?: GuestStatus;
    canContribute?: boolean;
    notes?: string;
    isDemo?: boolean;
  },
): Promise<GuestRecord> {
  const { db } = getAdapters();
  const ev = await getEventOrThrow(eventId);
  assertHostOrAdmin(ev, auth);

  const email = normalizeEmail(input.email);
  const phone = normalizePhone(input.phone);
  if (!email && !phone) {
    throw new BadRequestError('Provide at least an email address or phone number.');
  }

  const existing = await db.query<GuestRecord>({ pk: `EVENT#${eventId}`, skPrefix: 'GUEST#' });
  const duplicate = existing.find(
    (g) => (email && g.email === email) || (phone && g.phone === phone),
  );
  if (duplicate) {
    throw new ConflictError(`A guest matching this contact already exists (${duplicate.fullName}).`);
  }

  const now = nowIso();
  const id = newId('gst');
  const record: GuestRecord = {
    PK: `EVENT#${eventId}`,
    SK: `GUEST#${id}`,
    GSI1PK: `EVENT_GUESTS#${eventId}`,
    GSI1SK: `NAME#${input.fullName.toLowerCase()}#${id}`,
    entityType: 'Guest',
    id,
    eventId,
    fullName: input.fullName.trim(),
    email,
    phone,
    category: input.category || 'friends',
    status: input.status || 'invited',
    canContribute: input.canContribute ?? true,
    notes: input.notes?.trim() || undefined,
    hasAccessed: false,
    accessCount: 0,
    contributionCount: 0,
    contributedTotal: 0,
    reservationCount: 0,
    isDemo: input.isDemo,
    createdAt: now,
    updatedAt: now,
  };
  await db.put(record);
  return record;
}

export async function bulkAddGuests(
  auth: AuthContext,
  eventId: string,
  items: Array<{
    fullName: string;
    email?: string;
    phone?: string;
    category?: GuestCategory;
    status?: GuestStatus;
    canContribute?: boolean;
    notes?: string;
  }>,
): Promise<{ added: GuestRecord[]; skipped: Array<{ fullName: string; reason: string }> }> {
  const added: GuestRecord[] = [];
  const skipped: Array<{ fullName: string; reason: string }> = [];
  for (const item of items) {
    try {
      const g = await addGuest(auth, eventId, item);
      added.push(g);
    } catch (err) {
      skipped.push({
        fullName: item.fullName,
        reason: err instanceof Error ? err.message : 'Skipped duplicate or invalid row',
      });
    }
  }
  return { added, skipped };
}

export async function listGuests(
  auth: AuthContext,
  eventId: string,
  filters: { search?: string; status?: string; category?: string } = {},
): Promise<{ guests: GuestRecord[]; metrics: GuestMetrics }> {
  const { db } = getAdapters();
  const ev = await getEventOrThrow(eventId);
  assertHostOrAdmin(ev, auth);

  const [all, contribs] = await Promise.all([
    db.query<GuestRecord>({ pk: `EVENT#${eventId}`, skPrefix: 'GUEST#' }),
    db.query<ContributionRecord>({
      indexName: 'GSI2',
      pk: 'ENTITY#CONTRIBUTION',
      skPrefix: `EVENT#${eventId}#`,
    }),
  ]);

  // Enrich live contribution stats safely (only visible to host/admin)
  const enriched = all.map((g) => {
    const matchedContribs = contribs.filter(
      (c) =>
        (c.contributorId && c.contributorId === `guest:${g.id}`) ||
        c.contributorName.toLowerCase() === g.fullName.toLowerCase(),
    );
    const total = roundMoney(matchedContribs.reduce((s, c) => s + c.amount, 0));
    return {
      ...g,
      contributionCount: Math.max(g.contributionCount, matchedContribs.length),
      contributedTotal: Math.max(g.contributedTotal, total),
    };
  });

  const q = filters.search?.trim().toLowerCase();
  const filtered = enriched.filter((g) => {
    if (filters.status && filters.status !== 'all' && g.status !== filters.status) return false;
    if (filters.category && filters.category !== 'all' && g.category !== filters.category) return false;
    if (q) {
      const hay = `${g.fullName} ${g.email || ''} ${g.phone || ''} ${g.notes || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  filtered.sort((a, b) => a.fullName.localeCompare(b.fullName));
  const metrics = await getGuestMetrics(eventId);
  return { guests: filtered, metrics };
}

export async function updateGuest(
  auth: AuthContext,
  eventId: string,
  guestId: string,
  updates: {
    fullName?: string;
    email?: string;
    phone?: string;
    category?: GuestCategory;
    status?: GuestStatus;
    canContribute?: boolean;
    notes?: string;
  },
): Promise<GuestRecord> {
  const { db } = getAdapters();
  const ev = await getEventOrThrow(eventId);
  assertHostOrAdmin(ev, auth);

  const existing = await db.get<GuestRecord>(`EVENT#${eventId}`, `GUEST#${guestId}`);
  if (!existing) throw new NotFoundError('Guest not found.');

  const patch: Record<string, unknown> = {};
  if (updates.fullName !== undefined) patch.fullName = updates.fullName.trim();
  if (updates.email !== undefined) patch.email = normalizeEmail(updates.email);
  if (updates.phone !== undefined) patch.phone = normalizePhone(updates.phone);
  if (updates.category !== undefined) patch.category = updates.category;
  if (updates.status !== undefined) patch.status = updates.status;
  if (updates.canContribute !== undefined) patch.canContribute = updates.canContribute;
  if (updates.notes !== undefined) patch.notes = updates.notes.trim() || undefined;

  return db.update<GuestRecord>(`EVENT#${eventId}`, `GUEST#${guestId}`, patch);
}

export async function removeGuest(auth: AuthContext, eventId: string, guestId: string): Promise<void> {
  const { db } = getAdapters();
  const ev = await getEventOrThrow(eventId);
  assertHostOrAdmin(ev, auth);

  const existing = await db.get<GuestRecord>(`EVENT#${eventId}`, `GUEST#${guestId}`);
  if (!existing) throw new NotFoundError('Guest not found.');
  await db.delete(`EVENT#${eventId}`, `GUEST#${guestId}`);
}

/** Safe CSV export neutralizing spreadsheet formula injection */
export async function exportGuestsCsv(auth: AuthContext, eventId: string): Promise<string> {
  const { guests } = await listGuests(auth, eventId);
  const esc = (val: unknown): string => {
    const raw = String(val ?? '');
    const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const header = ['Full Name', 'Email', 'Phone', 'Category', 'Status', 'Can Contribute', 'Accessed', 'Contributed (Demo INR)', 'Notes'];
  const rows = guests.map((g) => [
    g.fullName,
    g.email || '',
    g.phone || '',
    g.category,
    g.status,
    g.canContribute ? 'Yes' : 'No',
    g.hasAccessed ? 'Yes' : 'No',
    g.contributedTotal || 0,
    g.notes || '',
  ]);
  return [header, ...rows].map((r) => r.map(esc).join(',')).join('\n');
}

export async function resolveGuestSession(
  eventId: string,
  rawToken?: string,
): Promise<{
  guest: GuestRecord;
  session: CelebrationAccessSessionRecord;
} | null> {
  if (!rawToken) return null;
  const { db } = getAdapters();
  const tokenHash = hashAccessToken(rawToken.trim());
  const session = await db.get<CelebrationAccessSessionRecord>(
    `EVENT#${eventId}`,
    `GSESSION#${tokenHash}`,
  );
  if (!session) return null;
  if (new Date(session.expiresAt).getTime() <= Date.now()) return null;

  const guest = await db.get<GuestRecord>(`EVENT#${eventId}`, `GUEST#${session.guestId}`);
  if (!guest || !isGuestApproved(guest)) return null;
  return { guest, session };
}

/**
 * Visitor identification & local demo invitation verification flow.
 * Does NOT leak whether a particular phone/email exists when ineligible.
 * Clearly marked as local_demo_verified (no real SMS/email OTP dispatched).
 */
export async function verifyGuestAccess(
  eventId: string,
  input: {
    fullName: string;
    email?: string;
    phone?: string;
    inviteToken?: string;
  },
): Promise<
  | {
      eligible: true;
      accessToken: string;
      guest: { id: string; fullName: string; category: GuestCategory; status: GuestStatus; canContribute: boolean };
      verificationNotice: string;
    }
  | {
      eligible: false;
      message: string;
    }
> {
  const { db } = getAdapters();
  const ev = await getEventOrThrow(eventId);

  const email = normalizeEmail(input.email);
  const phone = normalizePhone(input.phone);

  if (ev.visibility !== 'public' && !ev.invitationLinkEnabled && input.inviteToken) {
    return {
      eligible: false,
      message: 'This invitation link is currently paused by the host.',
    };
  }

  // If private and link token is supplied, verify it matches active link token
  if (ev.visibility === 'private' && input.inviteToken && ev.invitationToken) {
    if (input.inviteToken !== ev.invitationToken) {
      return {
        eligible: false,
        message: 'This invitation link is invalid or has been revoked by the host.',
      };
    }
  }

  const guests = await db.query<GuestRecord>({ pk: `EVENT#${eventId}`, skPrefix: 'GUEST#' });
  const matched = guests.find(
    (g) => isGuestApproved(g) && ((email && g.email === email) || (phone && g.phone === phone)),
  );

  // Generic denial message — does NOT leak whether contact exists as pending/rejected or another guest
  if (!matched) {
    return {
      eligible: false,
      message: "Looks like you haven't received an invitation yet.",
    };
  }

  const now = nowIso();
  const rawToken = crypto.randomBytes(24).toString('base64url');
  const tokenHash = hashAccessToken(rawToken);
  const expiresAt = new Date(Date.now() + 48 * 3600 * 1000).toISOString();

  const session: CelebrationAccessSessionRecord = {
    PK: `EVENT#${eventId}`,
    SK: `GSESSION#${tokenHash}`,
    entityType: 'CelebrationAccessSession',
    tokenHash,
    eventId,
    guestId: matched.id,
    guestName: matched.fullName,
    guestEmail: matched.email,
    guestPhone: matched.phone,
    canContribute: matched.canContribute,
    verificationMode: 'local_demo_verified',
    ttl: Math.floor(Date.now() / 1000) + 48 * 3600,
    expiresAt,
    createdAt: now,
    updatedAt: now,
  };
  await db.put(session);

  // Record guest access timestamp & count
  await db.update(
    `EVENT#${eventId}`,
    `GUEST#${matched.id}`,
    {
      hasAccessed: true,
      lastAccessedAt: now,
      status: matched.status === 'invited' ? 'accepted' : matched.status,
    },
    undefined,
    { accessCount: 1 },
  );

  return {
    eligible: true,
    accessToken: rawToken,
    guest: {
      id: matched.id,
      fullName: matched.fullName,
      category: matched.category,
      status: matched.status === 'invited' ? 'accepted' : matched.status,
      canContribute: matched.canContribute,
    },
    verificationNotice:
      'Demo Verification Mode: Matched locally against the host guest list. No real SMS or email OTP was sent.',
  };
}

export async function createAccessRequest(
  eventId: string,
  input: {
    fullName: string;
    relationship: string;
    email?: string;
    phone?: string;
    message?: string;
  },
): Promise<{ requestId: string; status: 'pending'; message: string }> {
  const { db } = getAdapters();
  const ev = await getEventOrThrow(eventId);
  const email = normalizeEmail(input.email);
  const phone = normalizePhone(input.phone);

  if (!email && !phone) {
    throw new BadRequestError('Please provide an email address or phone number.');
  }

  // Prevent spam duplicates without revealing whether contact is already in the guest list
  const existingReqs = await db.query<AccessRequestRecord>({
    pk: `EVENT#${eventId}`,
    skPrefix: 'ACCESSREQ#',
  });
  const pendingDup = existingReqs.find(
    (r) => r.status === 'pending' && ((email && r.email === email) || (phone && r.phone === phone)),
  );
  if (pendingDup) {
    return {
      requestId: pendingDup.id,
      status: 'pending',
      message: 'Your invitation request has been sent to the host. You will receive access once it is approved.',
    };
  }

  const now = nowIso();
  const id = newId('arq');
  const record: AccessRequestRecord = {
    PK: `EVENT#${eventId}`,
    SK: `ACCESSREQ#${id}`,
    GSI1PK: `EVENT_ACCESSREQ#${eventId}`,
    GSI1SK: `STATUS#pending#${now}`,
    entityType: 'AccessRequest',
    id,
    eventId,
    fullName: input.fullName.trim(),
    relationship: input.relationship.trim(),
    email,
    phone,
    message: input.message?.trim() || undefined,
    status: 'pending',
    createdAt: now,
    updatedAt: now,
  };
  await db.put(record);

  await createNotification({
    userId: ev.hostId,
    type: 'access_requested',
    title: 'New invitation access request',
    message: `${record.fullName} (${record.relationship}) requested access to ${ev.title}.`,
    link: `/celebrations/${ev.slug}`,
  });

  return {
    requestId: record.id,
    status: 'pending',
    message: 'Your invitation request has been sent to the host. You will receive access once it is approved.',
  };
}

export async function listAccessRequests(
  auth: AuthContext,
  eventId: string,
): Promise<AccessRequestRecord[]> {
  const { db } = getAdapters();
  const ev = await getEventOrThrow(eventId);
  assertHostOrAdmin(ev, auth);

  const list = await db.query<AccessRequestRecord>({
    pk: `EVENT#${eventId}`,
    skPrefix: 'ACCESSREQ#',
  });
  return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function approveAccessRequest(
  auth: AuthContext,
  eventId: string,
  requestId: string,
  options: { category?: GuestCategory; canContribute?: boolean; reviewNote?: string } = {},
): Promise<{ request: AccessRequestRecord; guest: GuestRecord }> {
  const { db } = getAdapters();
  const ev = await getEventOrThrow(eventId);
  assertHostOrAdmin(ev, auth);

  const req = await db.get<AccessRequestRecord>(`EVENT#${eventId}`, `ACCESSREQ#${requestId}`);
  if (!req) throw new NotFoundError('Access request not found.');

  // Reuse existing guest if contact already present, otherwise create new approved guest
  const existingGuests = await db.query<GuestRecord>({ pk: `EVENT#${eventId}`, skPrefix: 'GUEST#' });
  let guest = existingGuests.find(
    (g) => (req.email && g.email === req.email) || (req.phone && g.phone === req.phone),
  );

  if (guest) {
    guest = await db.update<GuestRecord>(`EVENT#${eventId}`, `GUEST#${guest.id}`, {
      status: 'approved',
      canContribute: options.canContribute ?? true,
      category: options.category ?? guest.category,
    });
  } else {
    guest = await addGuest(auth, eventId, {
      fullName: req.fullName,
      email: req.email,
      phone: req.phone,
      category: options.category || 'relatives',
      status: 'approved',
      canContribute: options.canContribute ?? true,
      notes: `Approved from access request (${req.relationship})${req.message ? `: ${req.message}` : ''}`,
    });
  }

  const now = nowIso();
  const updatedReq = await db.update<AccessRequestRecord>(`EVENT#${eventId}`, `ACCESSREQ#${requestId}`, {
    status: 'approved',
    reviewedBy: auth.userId,
    reviewedAt: now,
    reviewNote: options.reviewNote,
    guestId: guest.id,
    GSI1SK: `STATUS#approved#${req.createdAt}`,
  });

  return { request: updatedReq, guest };
}

export async function rejectAccessRequest(
  auth: AuthContext,
  eventId: string,
  requestId: string,
  reviewNote?: string,
): Promise<AccessRequestRecord> {
  const { db } = getAdapters();
  const ev = await getEventOrThrow(eventId);
  assertHostOrAdmin(ev, auth);

  const req = await db.get<AccessRequestRecord>(`EVENT#${eventId}`, `ACCESSREQ#${requestId}`);
  if (!req) throw new NotFoundError('Access request not found.');

  const now = nowIso();
  return db.update<AccessRequestRecord>(`EVENT#${eventId}`, `ACCESSREQ#${requestId}`, {
    status: 'rejected',
    reviewedBy: auth.userId,
    reviewedAt: now,
    reviewNote,
    GSI1SK: `STATUS#rejected#${req.createdAt}`,
  });
}

export async function updateAccessSettings(
  auth: AuthContext,
  eventId: string,
  updates: {
    visibility?: CelebrationVisibility;
    contributionAccess?: ContributionAccessMode;
    invitationLinkEnabled?: boolean;
    welcomeMessage?: string;
  },
): Promise<CelebrationRecord> {
  const { db } = getAdapters();
  const ev = await getEventOrThrow(eventId);
  assertHostOrAdmin(ev, auth);

  const patch: Record<string, unknown> = {};
  if (updates.visibility !== undefined) patch.visibility = updates.visibility;
  if (updates.contributionAccess !== undefined) patch.contributionAccess = updates.contributionAccess;
  if (updates.invitationLinkEnabled !== undefined) patch.invitationLinkEnabled = updates.invitationLinkEnabled;
  if (updates.welcomeMessage !== undefined) patch.welcomeMessage = updates.welcomeMessage;
  if (!ev.invitationToken) {
    patch.invitationToken = generateInviteToken();
  }
  return db.update<CelebrationRecord>(`EVENT#${eventId}`, 'DETAILS', patch);
}

export async function regenerateInvitationLink(
  auth: AuthContext,
  eventId: string,
): Promise<{ invitationToken: string; invitationLinkEnabled: boolean }> {
  const { db } = getAdapters();
  const ev = await getEventOrThrow(eventId);
  assertHostOrAdmin(ev, auth);

  const invitationToken = generateInviteToken();
  await db.update(`EVENT#${eventId}`, 'DETAILS', {
    invitationToken,
    invitationLinkEnabled: true,
  });
  return { invitationToken, invitationLinkEnabled: true };
}
