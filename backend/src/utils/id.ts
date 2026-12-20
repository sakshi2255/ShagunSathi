import crypto from 'node:crypto';

export function newId(prefix?: string): string {
  const raw = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
  return prefix ? `${prefix}_${raw}` : raw;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  return base || 'celebration';
}

export function generateOtp(): string {
  return String(crypto.randomInt(100000, 999999));
}

export function roundMoney(amount: number): number {
  return Math.round(amount * 100) / 100;
}

export function safeJsonParse<T>(raw: string | undefined | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function isExpired(isoDate: string | undefined): boolean {
  if (!isoDate) return false;
  return new Date(isoDate).getTime() <= Date.now();
}
