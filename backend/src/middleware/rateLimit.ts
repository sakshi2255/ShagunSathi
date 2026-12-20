import { getConfig } from '../config/env.js';
import { TooManyRequestsError } from '../utils/errors.js';

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

export function checkRateLimit(key: string): void {
  const cfg = getConfig();
  const now = Date.now();
  const current = buckets.get(key);
  if (!current || current.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + cfg.rateLimitWindowMs });
    return;
  }
  current.count += 1;
  if (current.count > cfg.rateLimitMaxRequests) {
    throw new TooManyRequestsError('Too many requests. Please slow down and try again.');
  }
  // Occasional cleanup
  if (buckets.size > 5000) {
    for (const [k, b] of buckets.entries()) {
      if (b.resetAt <= now) buckets.delete(k);
    }
  }
}

export function resetRateLimits(): void {
  buckets.clear();
}
