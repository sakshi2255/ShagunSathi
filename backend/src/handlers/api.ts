import path from 'node:path';
import { getAdapters } from '../adapters/index.js';
import { getConfig } from '../config/env.js';
import { parseAuthHeader, requireAuth, requireRole } from '../middleware/auth.js';
import { checkRateLimit } from '../middleware/rateLimit.js';
import * as adminService from '../services/admin.service.js';
import * as authService from '../services/auth.service.js';
import * as celebrationService from '../services/celebration.service.js';
import * as deliveryService from '../services/delivery.service.js';
import * as guestService from '../services/guest.service.js';
import * as marketplaceService from '../services/marketplace.service.js';
import * as notificationService from '../services/notification.service.js';
import * as wishlistService from '../services/wishlist.service.js';
import { AppError, BadRequestError, NotFoundError } from '../utils/errors.js';
import {
  type ApiGatewayV2Event,
  type ApiGatewayV2Result,
  binaryResponse,
  buildCorsHeaders,
  jsonResponse,
  matchRoute,
  normalizeHeaders,
  type HttpRequest,
} from '../utils/http.js';
import { newId, safeJsonParse } from '../utils/id.js';
import {
  bulkCreateGuestsSchema,
  createAccessRequestSchema,
  createCelebrationSchema,
  createContributionSchema,
  createDeliverySchema,
  createGuestSchema,
  createListingSchema,
  createReportSchema,
  createRouteSchema,
  createWishlistItemSchema,
  guestIdentifySchema,
  loginSchema,
  otpConfirmSchema,
  registerSchema,
  reserveItemSchema,
  resolveReportSchema,
  reviewAccessRequestSchema,
  updateAccessSettingsSchema,
  updateCelebrationSchema,
  updateGuestSchema,
  updateListingSchema,
  updateProfileSchema,
  updateWishlistItemSchema,
  uploadImageSchema,
  validate,
} from '../validators/schemas.js';

const MIME_TO_EXT: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

type RouteHandler = (req: HttpRequest) => Promise<ApiGatewayV2Result | unknown>;

interface RouteDef {
  method: string;
  pattern: string;
  handle: RouteHandler;
}

const routes: RouteDef[] = [
  // Health & Meta
  {
    method: 'GET',
    pattern: '/api/health',
    handle: async () => {
      const cfg = getConfig();
      const { db, storage } = getAdapters();
      return {
        status: 'ok',
        service: 'ShagunSaathi API',
        environment: cfg.appEnv,
        databaseProvider: db.provider,
        storageProvider: storage.provider,
        region: cfg.awsRegion,
        demoMode: cfg.demoMode,
        timestamp: new Date().toISOString(),
      };
    },
  },
  {
    method: 'GET',
    pattern: '/api/stats/public',
    handle: async () => adminService.getPublicStats(),
  },

  // Auth
  {
    method: 'POST',
    pattern: '/api/auth/register',
    handle: async (req) => {
      const body = validate(registerSchema, req.body);
      return authService.registerUser(body);
    },
  },
  {
    method: 'POST',
    pattern: '/api/auth/login',
    handle: async (req) => {
      const body = validate(loginSchema, req.body);
      return authService.loginUser(body);
    },
  },
  {
    method: 'GET',
    pattern: '/api/auth/me',
    handle: async (req) => {
      const user = requireAuth(req.auth);
      const profile = await authService.getUserById(user.userId);
      return { user: profile };
    },
  },
  {
    method: 'PATCH',
    pattern: '/api/auth/profile',
    handle: async (req) => {
      const user = requireAuth(req.auth);
      const body = validate(updateProfileSchema, req.body);
      const updated = await authService.updateUserProfile(user.userId, body);
      return { user: updated };
    },
  },
  {
    method: 'GET',
    pattern: '/api/me/summary',
    handle: async (req) => {
      const user = requireAuth(req.auth);
      const [celebrations, reservations, contributions, listings, routesList, deliveries, notifications] =
        await Promise.all([
          celebrationService.listCelebrations({ hostId: user.userId, includeArchived: true, viewer: user }),
          wishlistService.getUserReservations(user.userId),
          wishlistService.getUserContributions(user.userId),
          marketplaceService.listMarketplaceListings({ sellerId: user.userId, includeArchived: true }),
          deliveryService.listRoutes({ travellerId: user.userId }),
          deliveryService.listDeliveries(user),
          notificationService.listNotifications(user.userId),
        ]);
      const myDeliveries = deliveries.filter(
        (d) => d.requesterId === user.userId || d.travellerId === user.userId,
      );
      const earnedFees = myDeliveries
        .filter((d) => d.travellerId === user.userId && d.status === 'delivered')
        .reduce((s, d) => s + (d.deliveryFee || 0), 0);
      return {
        celebrations,
        reservations,
        contributions,
        listings,
        routes: routesList,
        deliveries: myDeliveries,
        unreadNotifications: notifications.filter((n) => !n.read).length,
        earnedFeesSimulated: Math.round(earnedFees * 100) / 100,
      };
    },
  },

  // File Uploads (base64 JSON for seamless Lambda HTTP API & local support)
  {
    method: 'POST',
    pattern: '/api/uploads',
    handle: async (req) => {
      requireAuth(req.auth);
      const cfg = getConfig();
      const body = validate(uploadImageSchema, req.body);
      const cleanBase64 = body.dataBase64.replace(/^data:image\/[a-zA-Z+]+;base64,/, '');
      const buffer = Buffer.from(cleanBase64, 'base64');
      if (buffer.length === 0) {
        throw new BadRequestError('Uploaded file appears empty.');
      }
      if (buffer.length > cfg.maxUploadSizeBytes) {
        throw new BadRequestError(
          `Image exceeds maximum size limit of ${Math.round(cfg.maxUploadSizeBytes / 1024 / 1024)} MB.`,
        );
      }
      const ext = MIME_TO_EXT[body.contentType] || path.extname(body.fileName).toLowerCase() || '.png';
      const key = `${newId('img')}${ext}`;
      const { storage } = getAdapters();
      const saved = await storage.saveFile(key, buffer, body.contentType);
      return { key: saved.key, url: saved.url, size: buffer.length, contentType: body.contentType };
    },
  },
  {
    method: 'GET',
    pattern: '/api/uploads/:key',
    handle: async (req) => {
      const { storage } = getAdapters();
      const file = await storage.getFile(req.params.key);
      if (!file) throw new NotFoundError('Uploaded file not found.');
      return binaryResponse(200, file.buffer, file.contentType);
    },
  },

  // Celebrations
  {
    method: 'GET',
    pattern: '/api/celebrations',
    handle: async (req) => {
      const items = await celebrationService.listCelebrations({
        category: req.query.category,
        search: req.query.search,
        hostId: req.query.hostId === 'me' ? req.auth?.userId : req.query.hostId,
        includeArchived: req.query.includeArchived === 'true',
        viewer: req.auth,
      });
      return { celebrations: items };
    },
  },
  {
    method: 'POST',
    pattern: '/api/celebrations',
    handle: async (req) => {
      const auth = requireAuth(req.auth);
      const body = validate(createCelebrationSchema, req.body);
      const celebration = await celebrationService.createCelebration(auth, body);
      return { celebration };
    },
  },
  {
    method: 'GET',
    pattern: '/api/celebrations/:idOrSlug',
    handle: async (req) => {
      const guestToken = req.headers['x-guest-access-token'];
      const celebration = await celebrationService.getCelebrationByIdOrSlug(
        req.params.idOrSlug,
        req.auth,
        guestToken,
        req.query.invite,
      );
      return { celebration };
    },
  },
  // Privacy & Invitation Settings
  {
    method: 'PATCH',
    pattern: '/api/celebrations/:eventId/access-settings',
    handle: async (req) => {
      const auth = requireAuth(req.auth);
      const body = validate(updateAccessSettingsSchema, req.body);
      const celebration = await guestService.updateAccessSettings(auth, req.params.eventId, body);
      return { celebration };
    },
  },
  {
    method: 'POST',
    pattern: '/api/celebrations/:eventId/invitation-links/regenerate',
    handle: async (req) => {
      const auth = requireAuth(req.auth);
      return guestService.regenerateInvitationLink(auth, req.params.eventId);
    },
  },
  // Guest Management (Host/Admin only — never publicly exposed)
  {
    method: 'GET',
    pattern: '/api/celebrations/:eventId/guests',
    handle: async (req) => {
      const auth = requireAuth(req.auth);
      return guestService.listGuests(auth, req.params.eventId, {
        search: req.query.search,
        status: req.query.status,
        category: req.query.category,
      });
    },
  },
  {
    method: 'GET',
    pattern: '/api/celebrations/:eventId/guests/export',
    handle: async (req) => {
      const auth = requireAuth(req.auth);
      const csv = await guestService.exportGuestsCsv(auth, req.params.eventId);
      return {
        statusCode: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="guests-${req.params.eventId}.csv"`,
        },
        body: csv,
      };
    },
  },
  {
    method: 'POST',
    pattern: '/api/celebrations/:eventId/guests',
    handle: async (req) => {
      const auth = requireAuth(req.auth);
      const body = validate(createGuestSchema, req.body);
      const guest = await guestService.addGuest(auth, req.params.eventId, body);
      return { guest };
    },
  },
  {
    method: 'POST',
    pattern: '/api/celebrations/:eventId/guests/bulk',
    handle: async (req) => {
      const auth = requireAuth(req.auth);
      const body = validate(bulkCreateGuestsSchema, req.body);
      return guestService.bulkAddGuests(auth, req.params.eventId, body.guests);
    },
  },
  {
    method: 'PATCH',
    pattern: '/api/celebrations/:eventId/guests/:guestId',
    handle: async (req) => {
      const auth = requireAuth(req.auth);
      const body = validate(updateGuestSchema, req.body);
      const guest = await guestService.updateGuest(
        auth,
        req.params.eventId,
        req.params.guestId,
        body,
      );
      return { guest };
    },
  },
  {
    method: 'DELETE',
    pattern: '/api/celebrations/:eventId/guests/:guestId',
    handle: async (req) => {
      const auth = requireAuth(req.auth);
      await guestService.removeGuest(auth, req.params.eventId, req.params.guestId);
      return { deleted: true };
    },
  },
  // Guest Invitation Verification Flow (local demo verification)
  {
    method: 'POST',
    pattern: '/api/celebrations/:eventId/guest-access',
    handle: async (req) => {
      checkRateLimit(`guest-access:${req.sourceIp}:${req.params.eventId}`);
      const body = validate(guestIdentifySchema, req.body);
      return guestService.verifyGuestAccess(req.params.eventId, body);
    },
  },
  {
    method: 'GET',
    pattern: '/api/celebrations/:eventId/guest-access/me',
    handle: async (req) => {
      const token = req.headers['x-guest-access-token'];
      const resolved = await guestService.resolveGuestSession(req.params.eventId, token);
      if (!resolved) {
        return { verified: false, guest: null };
      }
      return {
        verified: true,
        guest: {
          id: resolved.guest.id,
          fullName: resolved.guest.fullName,
          category: resolved.guest.category,
          status: resolved.guest.status,
          canContribute: resolved.guest.canContribute,
        },
      };
    },
  },
  // Access Requests (rate-limited)
  {
    method: 'POST',
    pattern: '/api/celebrations/:eventId/access-requests',
    handle: async (req) => {
      checkRateLimit(`access-req:${req.sourceIp}:${req.params.eventId}`);
      const body = validate(createAccessRequestSchema, req.body);
      return guestService.createAccessRequest(req.params.eventId, body);
    },
  },
  {
    method: 'GET',
    pattern: '/api/celebrations/:eventId/access-requests',
    handle: async (req) => {
      const auth = requireAuth(req.auth);
      const requests = await guestService.listAccessRequests(auth, req.params.eventId);
      return { requests };
    },
  },
  {
    method: 'POST',
    pattern: '/api/celebrations/:eventId/access-requests/:requestId/approve',
    handle: async (req) => {
      const auth = requireAuth(req.auth);
      const body = validate(reviewAccessRequestSchema, req.body ?? {});
      return guestService.approveAccessRequest(auth, req.params.eventId, req.params.requestId, body);
    },
  },
  {
    method: 'POST',
    pattern: '/api/celebrations/:eventId/access-requests/:requestId/reject',
    handle: async (req) => {
      const auth = requireAuth(req.auth);
      const body = validate(reviewAccessRequestSchema, req.body ?? {});
      const request = await guestService.rejectAccessRequest(
        auth,
        req.params.eventId,
        req.params.requestId,
        body.reviewNote,
      );
      return { request };
    },
  },
  {
    method: 'PATCH',
    pattern: '/api/celebrations/:id',
    handle: async (req) => {
      const auth = requireAuth(req.auth);
      const body = validate(updateCelebrationSchema, req.body);
      const celebration = await celebrationService.updateCelebration(auth, req.params.id, body);
      return { celebration };
    },
  },
  {
    method: 'DELETE',
    pattern: '/api/celebrations/:id',
    handle: async (req) => {
      const auth = requireAuth(req.auth);
      const hard = req.query.hard === 'true';
      return celebrationService.deleteOrArchiveCelebration(auth, req.params.id, hard);
    },
  },

  // Wishlist items, Reservations & Contributions
  {
    method: 'POST',
    pattern: '/api/celebrations/:eventId/items',
    handle: async (req) => {
      const auth = requireAuth(req.auth);
      const body = validate(createWishlistItemSchema, req.body);
      const item = await wishlistService.addWishlistItem(auth, req.params.eventId, body);
      return { item };
    },
  },
  {
    method: 'PATCH',
    pattern: '/api/celebrations/:eventId/items/:itemId',
    handle: async (req) => {
      const auth = requireAuth(req.auth);
      const body = validate(updateWishlistItemSchema, req.body);
      const item = await wishlistService.updateWishlistItem(
        auth,
        req.params.eventId,
        req.params.itemId,
        body,
      );
      return { item };
    },
  },
  {
    method: 'DELETE',
    pattern: '/api/celebrations/:eventId/items/:itemId',
    handle: async (req) => {
      const auth = requireAuth(req.auth);
      await wishlistService.deleteWishlistItem(auth, req.params.eventId, req.params.itemId);
      return { deleted: true };
    },
  },
  {
    method: 'GET',
    pattern: '/api/celebrations/:eventId/items/:itemId/matches',
    handle: async (req) => {
      const matches = await marketplaceService.findMatchingListingsForItem(
        req.params.eventId,
        req.params.itemId,
      );
      return { matches };
    },
  },
  {
    method: 'GET',
    pattern: '/api/celebrations/:eventId/items/:itemId/reservations',
    handle: async (req) => {
      const reservations = await wishlistService.getItemReservations(
        req.params.eventId,
        req.params.itemId,
      );
      return { reservations };
    },
  },
  {
    method: 'POST',
    pattern: '/api/celebrations/:eventId/items/:itemId/reserve',
    handle: async (req) => {
      const body = validate(reserveItemSchema, req.body ?? {});
      const guestToken = req.headers['x-guest-access-token'];
      return wishlistService.reserveWishlistItem(req.auth, req.params.eventId, req.params.itemId, {
        ...body,
        guestAccessToken: guestToken,
      });
    },
  },
  {
    method: 'POST',
    pattern: '/api/celebrations/:eventId/items/:itemId/reservations/:reservationId/release',
    handle: async (req) => {
      const auth = requireAuth(req.auth);
      return wishlistService.releaseReservation(
        auth,
        req.params.eventId,
        req.params.itemId,
        req.params.reservationId,
      );
    },
  },
  {
    method: 'GET',
    pattern: '/api/celebrations/:eventId/items/:itemId/contributions',
    handle: async (req) => {
      const contributions = await wishlistService.getItemContributions(req.params.itemId);
      return { contributions };
    },
  },
  {
    method: 'POST',
    pattern: '/api/celebrations/:eventId/items/:itemId/contributions',
    handle: async (req) => {
      const body = validate(createContributionSchema, req.body);
      const headerIdem = req.headers['idempotency-key'];
      const guestToken = req.headers['x-guest-access-token'];
      return wishlistService.createContribution(req.auth, req.params.eventId, req.params.itemId, {
        ...body,
        idempotencyKey: body.idempotencyKey || headerIdem,
        guestAccessToken: guestToken,
      });
    },
  },
  {
    method: 'POST',
    pattern: '/api/reservations/expire',
    handle: async (req) => {
      requireRole(req.auth, 'admin');
      return wishlistService.expireOverdueReservations();
    },
  },

  // Marketplace
  {
    method: 'GET',
    pattern: '/api/marketplace',
    handle: async (req) => {
      const listings = await marketplaceService.listMarketplaceListings({
        search: req.query.search,
        category: req.query.category,
        condition: req.query.condition,
        status: req.query.status,
        location: req.query.location,
        sellerId: req.query.sellerId === 'me' ? req.auth?.userId : req.query.sellerId,
        minPrice: req.query.minPrice ? Number(req.query.minPrice) : undefined,
        maxPrice: req.query.maxPrice ? Number(req.query.maxPrice) : undefined,
        sort: req.query.sort,
        includeArchived: req.query.includeArchived === 'true',
      });
      return { listings };
    },
  },
  {
    method: 'POST',
    pattern: '/api/marketplace',
    handle: async (req) => {
      const auth = requireAuth(req.auth);
      const body = validate(createListingSchema, req.body);
      const listing = await marketplaceService.createListing(auth, body);
      return { listing };
    },
  },
  {
    method: 'GET',
    pattern: '/api/marketplace/:id',
    handle: async (req) => {
      const listing = await marketplaceService.getListingById(req.params.id);
      return { listing };
    },
  },
  {
    method: 'PATCH',
    pattern: '/api/marketplace/:id',
    handle: async (req) => {
      const auth = requireAuth(req.auth);
      const body = validate(updateListingSchema, req.body);
      const listing = await marketplaceService.updateListing(auth, req.params.id, body);
      return { listing };
    },
  },
  {
    method: 'DELETE',
    pattern: '/api/marketplace/:id',
    handle: async (req) => {
      const auth = requireAuth(req.auth);
      await marketplaceService.deleteListing(auth, req.params.id);
      return { deleted: true };
    },
  },
  {
    method: 'POST',
    pattern: '/api/marketplace/:id/reserve',
    handle: async (req) => {
      const auth = requireAuth(req.auth);
      const listing = await marketplaceService.reserveListing(auth, req.params.id);
      return { listing };
    },
  },
  {
    method: 'POST',
    pattern: '/api/marketplace/:id/sold',
    handle: async (req) => {
      const auth = requireAuth(req.auth);
      const listing = await marketplaceService.markListingSold(auth, req.params.id);
      return { listing };
    },
  },
  {
    method: 'POST',
    pattern: '/api/marketplace/:id/relist',
    handle: async (req) => {
      const auth = requireAuth(req.auth);
      const price =
        req.body && typeof req.body === 'object' && 'price' in req.body
          ? Number((req.body as { price?: unknown }).price)
          : undefined;
      const listing = await marketplaceService.relistListing(
        auth,
        req.params.id,
        price !== undefined && Number.isFinite(price) ? price : undefined,
      );
      return { listing };
    },
  },

  // Community Delivery
  {
    method: 'GET',
    pattern: '/api/delivery/routes',
    handle: async (req) => {
      const routesList = await deliveryService.listRoutes({
        travellerId: req.query.travellerId === 'me' ? req.auth?.userId : req.query.travellerId,
        status: req.query.status,
      });
      return { routes: routesList };
    },
  },
  {
    method: 'POST',
    pattern: '/api/delivery/routes',
    handle: async (req) => {
      const auth = requireAuth(req.auth);
      const body = validate(createRouteSchema, req.body);
      const route = await deliveryService.createTravellerRoute(auth, body);
      return { route };
    },
  },
  {
    method: 'GET',
    pattern: '/api/delivery/matches',
    handle: async (req) => {
      const pickupLocation = req.query.pickupLocation || '';
      const destination = req.query.destination || '';
      const preferredDate = req.query.preferredDate || new Date().toISOString().slice(0, 10);
      const packageSize = (req.query.packageSize as 'small' | 'medium' | 'large') || 'small';
      const deliveryFee = Number(req.query.deliveryFee || 200);
      if (!pickupLocation || !destination) {
        throw new BadRequestError('pickupLocation and destination are required.');
      }
      const matches = await deliveryService.findMatchingRoutes({
        pickupLocation,
        destination,
        preferredDate,
        packageSize,
        deliveryFee: Number.isFinite(deliveryFee) ? deliveryFee : 200,
      });
      return { matches };
    },
  },
  {
    method: 'GET',
    pattern: '/api/delivery/requests',
    handle: async (req) => {
      const deliveries = await deliveryService.listDeliveries(req.auth);
      return { deliveries };
    },
  },
  {
    method: 'POST',
    pattern: '/api/delivery/requests',
    handle: async (req) => {
      const auth = requireAuth(req.auth);
      const body = validate(createDeliverySchema, req.body);
      const delivery = await deliveryService.createDeliveryRequest(auth, body);
      return { delivery };
    },
  },
  {
    method: 'POST',
    pattern: '/api/delivery/requests/:id/accept',
    handle: async (req) => {
      const auth = requireAuth(req.auth);
      const routeId =
        req.body && typeof req.body === 'object' && 'routeId' in req.body
          ? String((req.body as { routeId?: string }).routeId || '')
          : undefined;
      const delivery = await deliveryService.acceptDelivery(auth, req.params.id, routeId || undefined);
      return { delivery };
    },
  },
  {
    method: 'POST',
    pattern: '/api/delivery/requests/:id/pickup',
    handle: async (req) => {
      const auth = requireAuth(req.auth);
      const body = validate(otpConfirmSchema, req.body);
      const delivery = await deliveryService.confirmPickup(auth, req.params.id, body.otp);
      return { delivery };
    },
  },
  {
    method: 'POST',
    pattern: '/api/delivery/requests/:id/complete',
    handle: async (req) => {
      const auth = requireAuth(req.auth);
      const body = validate(otpConfirmSchema, req.body);
      const delivery = await deliveryService.confirmDelivery(auth, req.params.id, body.otp);
      return { delivery };
    },
  },

  // Notifications
  {
    method: 'GET',
    pattern: '/api/notifications',
    handle: async (req) => {
      const auth = requireAuth(req.auth);
      const notifications = await notificationService.listNotifications(auth.userId);
      return { notifications };
    },
  },
  {
    method: 'POST',
    pattern: '/api/notifications/:id/read',
    handle: async (req) => {
      const auth = requireAuth(req.auth);
      const notification = await notificationService.markNotificationRead(auth.userId, req.params.id);
      return { notification };
    },
  },
  {
    method: 'POST',
    pattern: '/api/notifications/read-all',
    handle: async (req) => {
      const auth = requireAuth(req.auth);
      return notificationService.markAllNotificationsRead(auth.userId);
    },
  },

  // Reports & Admin
  {
    method: 'POST',
    pattern: '/api/reports',
    handle: async (req) => {
      const auth = requireAuth(req.auth);
      const body = validate(createReportSchema, req.body);
      const report = await adminService.createReport(auth, body);
      return { report };
    },
  },
  {
    method: 'GET',
    pattern: '/api/admin/overview',
    handle: async (req) => {
      const auth = requireRole(req.auth, 'admin');
      return adminService.getAdminOverview(auth);
    },
  },
  {
    method: 'POST',
    pattern: '/api/admin/reports/:id/resolve',
    handle: async (req) => {
      const auth = requireRole(req.auth, 'admin');
      const body = validate(resolveReportSchema, req.body);
      const report = await adminService.resolveReport(auth, req.params.id, body);
      return { report };
    },
  },
];

function isGatewayResult(val: unknown): val is ApiGatewayV2Result {
  return Boolean(
    val &&
      typeof val === 'object' &&
      'statusCode' in val &&
      'headers' in val &&
      'body' in val,
  );
}

export async function handler(event: ApiGatewayV2Event): Promise<ApiGatewayV2Result> {
  const cfg = getConfig();
  const headers = normalizeHeaders(event.headers);
  const corsHeaders = buildCorsHeaders(headers.origin, cfg.corsOrigins);
  const method = (event.requestContext?.http?.method || 'GET').toUpperCase();
  const rawPath = event.rawPath || event.requestContext?.http?.path || '/';
  const sourceIp = event.requestContext?.http?.sourceIp || headers['x-forwarded-for'] || 'local';

  if (method === 'OPTIONS') {
    return { statusCode: 204, headers: corsHeaders, body: '' };
  }

  try {
    checkRateLimit(`${sourceIp}:${method}`);

    // Request body size guard (~8MB raw to accommodate 5MB base64 images)
    const rawBody = event.body
      ? event.isBase64Encoded
        ? Buffer.from(event.body, 'base64').toString('utf-8')
        : event.body
      : '';
    if (rawBody.length > 8 * 1024 * 1024) {
      throw new AppError(413, 'PAYLOAD_TOO_LARGE', 'Request payload exceeds size limit.');
    }

    const query: Record<string, string> = {};
    if (event.queryStringParameters) {
      for (const [k, v] of Object.entries(event.queryStringParameters)) {
        if (typeof v === 'string') query[k] = v;
      }
    }

    const auth = parseAuthHeader(headers.authorization);
    const parsedBody = rawBody ? safeJsonParse<unknown>(rawBody, null) : undefined;

    for (const route of routes) {
      if (route.method !== method) continue;
      const params = matchRoute(route.pattern, rawPath);
      if (!params) continue;

      const req: HttpRequest = {
        method,
        path: rawPath,
        query,
        headers,
        params,
        body: parsedBody,
        rawBody,
        sourceIp,
        auth,
      };

      const result = await route.handle(req);
      if (isGatewayResult(result)) {
        return {
          ...result,
          headers: { ...corsHeaders, ...result.headers },
        };
      }
      const createdStatus = method === 'POST' && !rawPath.endsWith('/login') && !rawPath.endsWith('/read-all') && !rawPath.endsWith('/expire') ? 201 : 200;
      return jsonResponse(createdStatus, result, corsHeaders);
    }

    throw new NotFoundError(`Route not found: ${method} ${rawPath}`);
  } catch (err: unknown) {
    if (err instanceof AppError) {
      return jsonResponse(
        err.statusCode,
        {
          error: {
            code: err.code,
            message: err.message,
            ...(err.details ? { details: err.details } : {}),
          },
        },
        corsHeaders,
      );
    }
    console.error('[ShagunSaathi API Error]', err instanceof Error ? err.message : 'Unknown error');
    return jsonResponse(
      500,
      {
        error: {
          code: 'INTERNAL_ERROR',
          message: 'An unexpected error occurred. Please try again.',
        },
      },
      corsHeaders,
    );
  }
}
