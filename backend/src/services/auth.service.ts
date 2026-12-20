import bcrypt from 'bcryptjs';
import { getAdapters } from '../adapters/index.js';
import { getConfig } from '../config/env.js';
import { signToken } from '../middleware/auth.js';
import type { PublicUser, UserRecord, UserRole } from '../types/models.js';
import { ConflictError, NotFoundError, UnauthorizedError } from '../utils/errors.js';
import { newId, nowIso } from '../utils/id.js';

export function toPublicUser(user: UserRecord): PublicUser {
  const { PK: _pk, SK: _sk, GSI1PK: _g1p, GSI1SK: _g1s, GSI2PK: _g2p, GSI2SK: _g2s, passwordHash: _ph, entityType: _et, ttl: _t, ...rest } = user;
  return rest;
}

export async function registerUser(input: {
  name: string;
  email: string;
  password: string;
  roles?: UserRole[];
  city?: string;
  phone?: string;
  isDemo?: boolean;
}): Promise<{ user: PublicUser; token: string }> {
  const { db } = getAdapters();
  const normalizedEmail = input.email.trim().toLowerCase();

  const existing = await db.query<UserRecord>({
    indexName: 'GSI1',
    pk: `USER_EMAIL#${normalizedEmail}`,
    limit: 1,
  });
  if (existing.length > 0) {
    throw new ConflictError('An account with this email already exists.');
  }

  const now = nowIso();
  const id = newId('usr');
  const passwordHash = await bcrypt.hash(input.password, 10);
  // Default roles include host, guest, seller, traveller so users can participate across the lifecycle
  const roles: UserRole[] = input.roles && input.roles.length
    ? Array.from(new Set(input.roles.filter((r) => r !== 'admin')))
    : ['host', 'guest', 'seller', 'traveller'];

  const record: UserRecord = {
    PK: `USER#${id}`,
    SK: 'PROFILE',
    GSI1PK: `USER_EMAIL#${normalizedEmail}`,
    GSI1SK: 'PROFILE',
    entityType: 'User',
    id,
    name: input.name.trim(),
    email: normalizedEmail,
    passwordHash,
    roles,
    city: input.city?.trim() || undefined,
    phone: input.phone?.trim() || undefined,
    isDemo: input.isDemo,
    createdAt: now,
    updatedAt: now,
  };

  await db.put(record, { mustNotExist: true, errorMessage: 'User already exists.' });

  const token = signToken({
    userId: record.id,
    email: record.email,
    name: record.name,
    roles: record.roles,
  });

  return { user: toPublicUser(record), token };
}

export async function loginUser(input: {
  email: string;
  password: string;
}): Promise<{ user: PublicUser; token: string }> {
  const { db } = getAdapters();
  const normalizedEmail = input.email.trim().toLowerCase();
  const matches = await db.query<UserRecord>({
    indexName: 'GSI1',
    pk: `USER_EMAIL#${normalizedEmail}`,
    limit: 1,
  });
  const record = matches[0];
  if (!record) {
    throw new UnauthorizedError('Invalid email or password.');
  }
  if (record.isDemo && !getConfig().demoMode) {
    throw new UnauthorizedError('Invalid email or password.');
  }
  const ok = await bcrypt.compare(input.password, record.passwordHash);
  if (!ok) {
    throw new UnauthorizedError('Invalid email or password.');
  }

  const token = signToken({
    userId: record.id,
    email: record.email,
    name: record.name,
    roles: record.roles,
  });

  return { user: toPublicUser(record), token };
}

export async function getUserById(userId: string): Promise<PublicUser> {
  const { db } = getAdapters();
  const record = await db.get<UserRecord>(`USER#${userId}`, 'PROFILE');
  if (!record) throw new NotFoundError('User not found.');
  return toPublicUser(record);
}

export async function updateUserProfile(
  userId: string,
  updates: {
    name?: string;
    city?: string;
    phone?: string;
    bio?: string;
    roles?: UserRole[];
    avatarUrl?: string;
  },
): Promise<PublicUser> {
  const { db } = getAdapters();
  const existing = await db.get<UserRecord>(`USER#${userId}`, 'PROFILE');
  if (!existing) throw new NotFoundError('User not found.');

  const safeUpdates: Record<string, unknown> = {};
  if (updates.name !== undefined) safeUpdates.name = updates.name.trim();
  if (updates.city !== undefined) safeUpdates.city = updates.city.trim();
  if (updates.phone !== undefined) safeUpdates.phone = updates.phone.trim();
  if (updates.bio !== undefined) safeUpdates.bio = updates.bio.trim();
  if (updates.avatarUrl !== undefined) safeUpdates.avatarUrl = updates.avatarUrl.trim();
  if (updates.roles !== undefined) {
    const keepAdmin = existing.roles.includes('admin') ? (['admin'] as UserRole[]) : [];
    const nextRoles = Array.from(new Set([...updates.roles.filter((r) => r !== 'admin'), ...keepAdmin]));
    safeUpdates.roles = nextRoles;
  }

  const updated = await db.update<UserRecord>(`USER#${userId}`, 'PROFILE', safeUpdates);
  return toPublicUser(updated);
}
