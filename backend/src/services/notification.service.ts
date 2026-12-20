import { getAdapters } from '../adapters/index.js';
import type { NotificationRecord } from '../types/models.js';
import { NotFoundError } from '../utils/errors.js';
import { newId, nowIso } from '../utils/id.js';

export async function createNotification(input: {
  userId: string;
  type: NotificationRecord['type'];
  title: string;
  message: string;
  link?: string;
}): Promise<NotificationRecord> {
  const { db } = getAdapters();
  const now = nowIso();
  const id = newId('ntf');
  const record: NotificationRecord = {
    PK: `USER#${input.userId}`,
    SK: `NOTIF#${now}#${id}`,
    entityType: 'Notification',
    id,
    userId: input.userId,
    type: input.type,
    title: input.title,
    message: input.message,
    link: input.link,
    read: false,
    createdAt: now,
    updatedAt: now,
  };
  await db.put(record);
  return record;
}

export async function listNotifications(userId: string): Promise<NotificationRecord[]> {
  const { db } = getAdapters();
  return db.query<NotificationRecord>({
    pk: `USER#${userId}`,
    skPrefix: 'NOTIF#',
    scanForward: false,
    limit: 60,
  });
}

export async function markNotificationRead(userId: string, notifId: string): Promise<NotificationRecord> {
  const { db } = getAdapters();
  const all = await listNotifications(userId);
  const found = all.find((n) => n.id === notifId);
  if (!found) throw new NotFoundError('Notification not found.');
  return db.update<NotificationRecord>(found.PK, found.SK, { read: true });
}

export async function markAllNotificationsRead(userId: string): Promise<{ updated: number }> {
  const { db } = getAdapters();
  const all = await listNotifications(userId);
  const unread = all.filter((n) => !n.read);
  for (const n of unread) {
    await db.update(n.PK, n.SK, { read: true });
  }
  return { updated: unread.length };
}
