import { getAdapters } from '../adapters/index.js';
import type {
  DeliveryRecord,
  PackageSize,
  TravellerRouteRecord,
} from '../types/models.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import type { AuthContext } from '../utils/http.js';
import { generateOtp, newId, nowIso, roundMoney } from '../utils/id.js';
import { createNotification } from './notification.service.js';

// Seeded Indian city coordinates for deterministic demo route/detour scoring
const CITY_COORDS: Record<string, { lat: number; lng: number }> = {
  mumbai: { lat: 19.076, lng: 72.8777 },
  pune: { lat: 18.5204, lng: 73.8567 },
  delhi: { lat: 28.6139, lng: 77.209 },
  'new delhi': { lat: 28.6139, lng: 77.209 },
  noida: { lat: 28.5355, lng: 77.391 },
  gurugram: { lat: 28.4595, lng: 77.0266 },
  gurgaon: { lat: 28.4595, lng: 77.0266 },
  jaipur: { lat: 26.9124, lng: 75.7873 },
  bengaluru: { lat: 12.9716, lng: 77.5946 },
  bangalore: { lat: 12.9716, lng: 77.5946 },
  mysuru: { lat: 12.2958, lng: 76.6394 },
  hyderabad: { lat: 17.385, lng: 78.4867 },
  chennai: { lat: 13.0827, lng: 80.2707 },
  kolkata: { lat: 22.5726, lng: 88.3639 },
  ahmedabad: { lat: 23.0225, lng: 72.5714 },
  surat: { lat: 21.1702, lng: 72.8311 },
  vadodara: { lat: 22.3072, lng: 73.1812 },
  indore: { lat: 22.7196, lng: 75.8577 },
  lucknow: { lat: 26.8467, lng: 80.9462 },
  kanpur: { lat: 26.4499, lng: 80.3319 },
  chandigarh: { lat: 30.7333, lng: 76.7794 },
  nagpur: { lat: 21.1458, lng: 79.0882 },
  nashik: { lat: 19.9975, lng: 73.7898 },
  lonavala: { lat: 18.7557, lng: 73.4091 },
  udaipur: { lat: 24.5854, lng: 73.7125 },
  agra: { lat: 27.1767, lng: 78.0081 },
  kochi: { lat: 9.9312, lng: 76.2673 },
  goa: { lat: 15.2993, lng: 74.124 },
  bhopal: { lat: 23.2599, lng: 77.4126 },
};

const SIZE_RANK: Record<PackageSize, number> = {
  small: 1,
  medium: 2,
  large: 3,
};

function normCity(city: string): string {
  return city.trim().toLowerCase();
}

function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * sinLng * sinLng;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export interface RouteMatchResult {
  route: TravellerRouteRecord;
  score: number;
  eligible: boolean;
  detourKm: number | null;
  dayDifference: number;
  breakdown: {
    routeOverlap: number;
    detourScore: number;
    dateCompatibility: number;
    capacityScore: number;
    feeAlignment: number;
  };
  explanations: string[];
}

/**
 * Deterministic delivery route scoring (0-100)
 * Explains route overlap, estimated detour km, travel date compatibility, capacity & fee.
 */
export function scoreRouteMatch(
  route: TravellerRouteRecord,
  request: {
    pickupLocation: string;
    destination: string;
    preferredDate: string;
    packageSize: PackageSize;
    deliveryFee: number;
  },
): RouteMatchResult {
  const rOrigin = normCity(route.origin);
  const rDest = normCity(route.destination);
  const rStops = (route.stops || []).map(normCity);
  const corridor = [rOrigin, ...rStops, rDest];

  const reqPick = normCity(request.pickupLocation);
  const reqDest = normCity(request.destination);

  const explanations: string[] = [];
  let routeOverlap = 0;
  let detourScore = 0;
  let detourKm: number | null = null;
  let eligible = true;

  const pickIdx = corridor.indexOf(reqPick);
  const destIdx = corridor.indexOf(reqDest);

  if (pickIdx !== -1 && destIdx !== -1 && pickIdx < destIdx) {
    routeOverlap = pickIdx === 0 && destIdx === corridor.length - 1 ? 40 : 34;
    detourKm = 0;
    detourScore = 20;
    explanations.push(
      routeOverlap === 40
        ? `Exact route match: ${route.origin} → ${route.destination}`
        : `Both pickup and drop fall along the planned corridor (${route.origin} → ${route.destination})`,
    );
  } else {
    const oC = CITY_COORDS[rOrigin];
    const dC = CITY_COORDS[rDest];
    const pC = CITY_COORDS[reqPick];
    const qC = CITY_COORDS[reqDest];
    if (oC && dC && pC && qC) {
      const direct = haversineKm(oC, dC);
      const via = haversineKm(oC, pC) + haversineKm(pC, qC) + haversineKm(qC, dC);
      detourKm = Math.max(0, Math.round(via - direct));
      if (detourKm <= 25) {
        routeOverlap = 28;
        detourScore = 18;
        explanations.push(`Very small estimated detour (~${detourKm} km)`);
      } else if (detourKm <= 80) {
        routeOverlap = 20;
        detourScore = 12;
        explanations.push(`Moderate estimated detour (~${detourKm} km)`);
      } else if (detourKm <= 160) {
        routeOverlap = 10;
        detourScore = 5;
        explanations.push(`Longer detour (~${detourKm} km)`);
      } else {
        routeOverlap = 0;
        detourScore = 0;
        eligible = false;
        explanations.push(`Incompatible route: detour ~${detourKm} km is too large`);
      }
    } else if (pickIdx !== -1 || destIdx !== -1) {
      routeOverlap = 16;
      detourScore = 8;
      explanations.push('Partial city match along route');
    } else {
      routeOverlap = 0;
      detourScore = 0;
      eligible = false;
      explanations.push('Route cities do not overlap with this request');
    }
  }

  // Date compatibility (up to 20 pts)
  const rDate = new Date(route.travelDate).getTime();
  const reqDate = new Date(request.preferredDate).getTime();
  const dayDifference =
    Number.isFinite(rDate) && Number.isFinite(reqDate)
      ? Math.round(Math.abs(rDate - reqDate) / (24 * 3600 * 1000))
      : 99;
  let dateCompatibility = 0;
  if (dayDifference === 0) {
    dateCompatibility = 20;
    explanations.push('Exact travel date match');
  } else if (dayDifference <= 1) {
    dateCompatibility = 16;
    explanations.push(`Within ${dayDifference} day of preferred date`);
  } else if (dayDifference <= 3) {
    dateCompatibility = 11;
    explanations.push(`Within ${dayDifference} days of preferred date`);
  } else if (dayDifference <= 7) {
    dateCompatibility = 5;
    explanations.push(`${dayDifference} days apart from preferred date`);
  } else {
    dateCompatibility = 0;
    eligible = false;
    explanations.push(`Travel date is ${dayDifference} days away (incompatible window)`);
  }

  // Capacity check (up to 10 pts)
  let capacityScore = 0;
  if (SIZE_RANK[route.availableCapacity] >= SIZE_RANK[request.packageSize]) {
    capacityScore = 10;
    explanations.push(`Capacity fits (${route.availableCapacity} available for ${request.packageSize} package)`);
  } else {
    capacityScore = 0;
    eligible = false;
    explanations.push(
      `Insufficient capacity (${route.availableCapacity} available, ${request.packageSize} needed)`,
    );
  }

  // Delivery fee alignment (up to 10 pts)
  let feeAlignment = 0;
  if (request.deliveryFee >= route.deliveryFee) {
    feeAlignment = 10;
    explanations.push(`Offered fee (₹${request.deliveryFee}) meets traveller rate (₹${route.deliveryFee})`);
  } else if (route.deliveryFee > 0 && request.deliveryFee >= route.deliveryFee * 0.75) {
    feeAlignment = 6;
    explanations.push(`Offered fee (₹${request.deliveryFee}) is close to traveller rate (₹${route.deliveryFee})`);
  } else {
    feeAlignment = 2;
    explanations.push(`Offered fee (₹${request.deliveryFee}) is below traveller rate (₹${route.deliveryFee})`);
  }

  const score = routeOverlap + detourScore + dateCompatibility + capacityScore + feeAlignment;

  return {
    route,
    score: Math.min(100, score),
    eligible,
    detourKm,
    dayDifference,
    breakdown: {
      routeOverlap,
      detourScore,
      dateCompatibility,
      capacityScore,
      feeAlignment,
    },
    explanations,
  };
}

export async function createTravellerRoute(
  auth: AuthContext,
  input: {
    origin: string;
    destination: string;
    stops?: string[];
    travelDate: string;
    availableCapacity: PackageSize;
    maxWeightKg?: number;
    preferredCategories?: string[];
    deliveryFee: number;
    notes?: string;
    isDemo?: boolean;
  },
): Promise<TravellerRouteRecord> {
  const { db } = getAdapters();
  const now = nowIso();
  const id = newId('trp');
  const record: TravellerRouteRecord = {
    PK: `TRAVELLER#${auth.userId}`,
    SK: `TRIP#${id}`,
    GSI1PK: 'ENTITY#TRIP',
    GSI1SK: `DATE#${input.travelDate}#${id}`,
    entityType: 'TravellerRoute',
    id,
    travellerId: auth.userId,
    travellerName: auth.name,
    origin: input.origin.trim(),
    destination: input.destination.trim(),
    stops: (input.stops || []).map((s) => s.trim()).filter(Boolean),
    travelDate: input.travelDate,
    availableCapacity: input.availableCapacity,
    maxWeightKg: input.maxWeightKg || 10,
    preferredCategories: input.preferredCategories || [],
    deliveryFee: roundMoney(input.deliveryFee),
    notes: input.notes,
    status: 'active',
    isDemo: input.isDemo,
    createdAt: now,
    updatedAt: now,
  };
  await db.put(record);
  return record;
}

export async function listRoutes(filters: { travellerId?: string; status?: string } = {}): Promise<TravellerRouteRecord[]> {
  const { db } = getAdapters();
  const all = await db.scanByEntity<TravellerRouteRecord>('TravellerRoute');
  return all
    .filter((r) => {
      if (filters.travellerId && r.travellerId !== filters.travellerId) return false;
      if (filters.status && filters.status !== 'all' && r.status !== filters.status) return false;
      return true;
    })
    .sort((a, b) => a.travelDate.localeCompare(b.travelDate));
}

export async function findMatchingRoutes(params: {
  pickupLocation: string;
  destination: string;
  preferredDate: string;
  packageSize: PackageSize;
  deliveryFee: number;
}): Promise<RouteMatchResult[]> {
  const routes = await listRoutes({ status: 'active' });
  return routes
    .map((r) => scoreRouteMatch(r, params))
    .sort((a, b) => Number(b.eligible) - Number(a.eligible) || b.score - a.score);
}

export async function createDeliveryRequest(
  auth: AuthContext,
  input: {
    pickupLocation: string;
    destination: string;
    preferredDate: string;
    itemDetails: string;
    packageSize: PackageSize;
    category?: string;
    deliveryFee: number;
    routeId?: string;
    listingId?: string;
    eventId?: string;
    itemId?: string;
    isDemo?: boolean;
  },
): Promise<DeliveryRecord> {
  const { db } = getAdapters();
  let matchedRoute: TravellerRouteRecord | null = null;
  let matchScore: number | undefined;
  let matchExplanation: string[] | undefined;

  if (input.routeId) {
    const allRoutes = await db.scanByEntity<TravellerRouteRecord>('TravellerRoute');
    matchedRoute = allRoutes.find((r) => r.id === input.routeId) ?? null;
    if (!matchedRoute) throw new NotFoundError('Selected traveller route not found.');
    if (matchedRoute.status !== 'active') {
      throw new ConflictError('Selected traveller route is no longer active.');
    }
    const evaluated = scoreRouteMatch(matchedRoute, input);
    if (!evaluated.eligible) {
      throw new BadRequestError(
        `Selected route is not compatible: ${evaluated.explanations.join('; ')}`,
      );
    }
    matchScore = evaluated.score;
    matchExplanation = evaluated.explanations;
  }

  const now = nowIso();
  const id = newId('del');
  const record: DeliveryRecord = {
    PK: `DELIVERY#${id}`,
    SK: 'DETAILS',
    GSI1PK: matchedRoute ? `TRAVELLER_DEL#${matchedRoute.travellerId}` : `REQ_DEL#${auth.userId}`,
    GSI1SK: `CREATED#${now}#${id}`,
    GSI2PK: 'ENTITY#DELIVERY',
    GSI2SK: `STATUS#requested#${now}`,
    entityType: 'Delivery',
    id,
    requesterId: auth.userId,
    requesterName: auth.name,
    travellerId: matchedRoute?.travellerId,
    travellerName: matchedRoute?.travellerName,
    routeId: matchedRoute?.id,
    listingId: input.listingId,
    eventId: input.eventId,
    itemId: input.itemId,
    pickupLocation: input.pickupLocation.trim(),
    destination: input.destination.trim(),
    preferredDate: input.preferredDate,
    itemDetails: input.itemDetails.trim(),
    packageSize: input.packageSize,
    category: input.category || 'Gifts & Decor',
    deliveryFee: roundMoney(input.deliveryFee),
    matchScore,
    matchExplanation,
    status: 'requested',
    simulated: true,
    isDemo: input.isDemo,
    createdAt: now,
    updatedAt: now,
  };

  await db.put(record);

  if (matchedRoute && matchedRoute.travellerId !== auth.userId) {
    await createNotification({
      userId: matchedRoute.travellerId,
      type: 'delivery_requested',
      title: 'New community delivery request!',
      message: `${auth.name} requested delivery of "${record.itemDetails}" (${record.pickupLocation} → ${record.destination}) for ₹${record.deliveryFee}.`,
      link: '/delivery',
    });
  }

  return record;
}

export async function listDeliveries(viewer: AuthContext | null): Promise<DeliveryRecord[]> {
  const { db } = getAdapters();
  const all = await db.scanByEntity<DeliveryRecord>('Delivery');
  all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return all.map((d) => {
    const isAdmin = viewer?.roles.includes('admin');
    const isRequester = viewer && d.requesterId === viewer.userId;
    const isTraveller = viewer && d.travellerId === viewer.userId;
    // In simulated demo mode, requester/admin sees OTPs to share with traveller for verification
    if (isAdmin || isRequester || isTraveller) {
      return d;
    }
    const { pickupOtp: _po, deliveryOtp: _do, ...safe } = d;
    return safe;
  });
}

export async function acceptDelivery(
  auth: AuthContext,
  deliveryId: string,
  routeId?: string,
): Promise<DeliveryRecord> {
  const { db } = getAdapters();
  const existing = await db.get<DeliveryRecord>(`DELIVERY#${deliveryId}`, 'DETAILS');
  if (!existing) throw new NotFoundError('Delivery request not found.');
  if (existing.status !== 'requested') {
    throw new ConflictError(`Delivery request is already "${existing.status}".`);
  }

  let chosenRoute: TravellerRouteRecord | undefined;
  if (routeId) {
    const allRoutes = await db.scanByEntity<TravellerRouteRecord>('TravellerRoute');
    chosenRoute = allRoutes.find((r) => r.id === routeId && r.travellerId === auth.userId);
    if (!chosenRoute) throw new NotFoundError('Traveller route not found for your account.');
    const evalRes = scoreRouteMatch(chosenRoute, existing);
    if (!evalRes.eligible) {
      throw new BadRequestError(`Your route is incompatible: ${evalRes.explanations.join('; ')}`);
    }
  }

  const pickupOtp = generateOtp();
  const deliveryOtp = generateOtp();

  const updated = await db.update<DeliveryRecord>(
    `DELIVERY#${deliveryId}`,
    'DETAILS',
    {
      status: 'accepted',
      travellerId: auth.userId,
      travellerName: auth.name,
      routeId: chosenRoute?.id ?? existing.routeId,
      pickupOtp,
      deliveryOtp,
      GSI1PK: `TRAVELLER_DEL#${auth.userId}`,
      GSI2SK: `STATUS#accepted#${existing.createdAt}`,
    },
    {
      mustExist: true,
      equals: { status: 'requested' },
      errorMessage: 'This delivery request has already been accepted by another traveller.',
    },
  );

  await createNotification({
    userId: existing.requesterId,
    type: 'delivery_accepted',
    title: 'Traveller accepted your delivery!',
    message: `${auth.name} accepted "${existing.itemDetails}". Share simulated Pickup OTP ${pickupOtp} at handover.`,
    link: '/delivery',
  });

  return updated;
}

export async function confirmPickup(
  auth: AuthContext,
  deliveryId: string,
  otp: string,
): Promise<DeliveryRecord> {
  const { db } = getAdapters();
  const existing = await db.get<DeliveryRecord>(`DELIVERY#${deliveryId}`, 'DETAILS');
  if (!existing) throw new NotFoundError('Delivery request not found.');
  if (existing.travellerId !== auth.userId && !auth.roles.includes('admin')) {
    throw new ForbiddenError('Only the assigned traveller or admin can confirm pickup.');
  }
  if (existing.status !== 'accepted') {
    throw new ConflictError(`Cannot confirm pickup when status is "${existing.status}".`);
  }
  if (!existing.pickupOtp || existing.pickupOtp !== otp.trim()) {
    throw new BadRequestError('Invalid simulated pickup OTP. Please check and try again.');
  }

  const now = nowIso();
  const updated = await db.update<DeliveryRecord>(
    `DELIVERY#${deliveryId}`,
    'DETAILS',
    {
      status: 'picked_up',
      pickupConfirmedAt: now,
      GSI2SK: `STATUS#picked_up#${existing.createdAt}`,
    },
    { mustExist: true, equals: { status: 'accepted' } },
  );

  await createNotification({
    userId: existing.requesterId,
    type: 'delivery_picked_up',
    title: 'Package picked up (simulated)',
    message: `${auth.name} confirmed pickup of "${existing.itemDetails}". Delivery OTP: ${existing.deliveryOtp}.`,
    link: '/delivery',
  });

  return updated;
}

export async function confirmDelivery(
  auth: AuthContext,
  deliveryId: string,
  otp: string,
): Promise<DeliveryRecord> {
  const { db } = getAdapters();
  const existing = await db.get<DeliveryRecord>(`DELIVERY#${deliveryId}`, 'DETAILS');
  if (!existing) throw new NotFoundError('Delivery request not found.');
  if (existing.travellerId !== auth.userId && !auth.roles.includes('admin')) {
    throw new ForbiddenError('Only the assigned traveller or admin can confirm delivery.');
  }
  if (existing.status !== 'picked_up') {
    throw new ConflictError(`Cannot confirm delivery when status is "${existing.status}".`);
  }
  if (!existing.deliveryOtp || existing.deliveryOtp !== otp.trim()) {
    throw new BadRequestError('Invalid simulated delivery OTP. Please check and try again.');
  }

  const now = nowIso();
  const updated = await db.update<DeliveryRecord>(
    `DELIVERY#${deliveryId}`,
    'DETAILS',
    {
      status: 'delivered',
      deliveredAt: now,
      GSI2SK: `STATUS#delivered#${existing.createdAt}`,
    },
    { mustExist: true, equals: { status: 'picked_up' } },
  );

  await createNotification({
    userId: existing.requesterId,
    type: 'delivery_completed',
    title: 'Delivery completed! (simulated)',
    message: `"${existing.itemDetails}" was marked delivered by ${auth.name}. Fee: ₹${existing.deliveryFee} (simulated).`,
    link: '/delivery',
  });

  return updated;
}
