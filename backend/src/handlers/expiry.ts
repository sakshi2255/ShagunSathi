import { expireOverdueReservations } from '../services/wishlist.service.js';

/**
 * Optional EventBridge scheduled Lambda handler to expire overdue gift reservations.
 * Disabled by default in infrastructure/template.yaml unless zero-cost eligibility is verified.
 */
export async function handler(): Promise<{ expiredCount: number; ranAt: string }> {
  const result = await expireOverdueReservations();
  return {
    ...result,
    ranAt: new Date().toISOString(),
  };
}
