import { z } from 'zod';
import { BadRequestError } from '../utils/errors.js';

export function validate<T extends z.ZodTypeAny>(schema: T, data: unknown): z.output<T> {
  const result = schema.safeParse(data);
  if (!result.success) {
    const first = result.error.issues[0];
    const message = first ? `${first.path.join('.') || 'input'}: ${first.message}` : 'Invalid input.';
    throw new BadRequestError(
      message,
      result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    );
  }
  return result.data as z.output<T>;
}

export const userRoleSchema = z.enum(['host', 'guest', 'seller', 'traveller', 'admin']);

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().email('Please enter a valid email address').max(120),
  password: z.string().min(6, 'Password must be at least 6 characters').max(100),
  roles: z.array(z.enum(['host', 'guest', 'seller', 'traveller'])).min(1).max(4).optional(),
  city: z.string().trim().max(80).optional(),
  phone: z.string().trim().max(24).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  city: z.string().trim().max(80).optional(),
  phone: z.string().trim().max(24).optional(),
  bio: z.string().trim().max(300).optional(),
  roles: z.array(z.enum(['host', 'guest', 'seller', 'traveller'])).min(1).max(4).optional(),
  avatarUrl: z.string().trim().max(500).optional(),
});

export const celebrationCategorySchema = z.enum([
  'wedding',
  'birthday',
  'anniversary',
  'diwali',
  'christmas',
  'housewarming',
  'baby_shower',
  'festival',
  'engagement',
  'graduation',
  'other',
]);

export const createCelebrationSchema = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(120),
  description: z.string().trim().min(5, 'Please add a short description').max(1200),
  category: celebrationCategorySchema,
  eventDate: z.string().trim().min(4, 'Event date is required').max(30),
  eventTime: z.string().trim().max(20).optional(),
  venue: z.string().trim().min(2, 'Venue is required').max(160),
  city: z.string().trim().min(2, 'City is required').max(80),
  coverImageUrl: z.string().trim().max(500).optional(),
  visibility: z.enum(['public', 'private']).default('public'),
  slug: z.string().trim().max(64).optional(),
});

export const updateCelebrationSchema = createCelebrationSchema.partial().extend({
  status: z.enum(['active', 'completed', 'archived']).optional(),
});

export const createWishlistItemSchema = z.object({
  name: z.string().trim().min(2, 'Item name is required').max(120),
  description: z.string().trim().max(600).default(''),
  category: z.string().trim().min(2).max(60).default('Home & Decor'),
  priority: z.enum(['essential', 'high', 'medium', 'nice_to_have']).default('medium'),
  quantity: z.coerce.number().int().min(1).max(50).default(1),
  targetAmount: z.coerce.number().positive('Target amount must be positive').max(10000000).optional(),
  fulfilmentMode: z.enum(['new', 'pre_owned', 'either', 'contribution']).default('either'),
  imageUrl: z.string().trim().max(500).optional(),
  linkedListingId: z.string().trim().max(80).optional(),
});

export const updateWishlistItemSchema = createWishlistItemSchema.partial();

export const reserveItemSchema = z.object({
  linkedListingId: z.string().trim().max(80).optional(),
  note: z.string().trim().max(300).optional(),
  ttlHours: z.coerce.number().int().min(1).max(168).optional(),
});

export const createContributionSchema = z.object({
  amount: z.coerce.number().positive('Contribution amount must be greater than zero').max(10000000),
  message: z.string().trim().max(300).optional(),
  idempotencyKey: z.string().trim().min(4).max(120).optional(),
});

export const listingConditionSchema = z.enum([
  'brand_new',
  'like_new',
  'gently_used',
  'used',
  'needs_repair',
]);

export const createListingSchema = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(120),
  description: z.string().trim().min(10, 'Description must be at least 10 characters').max(1200),
  category: z.string().trim().min(2).max(60),
  price: z.coerce.number().min(0, 'Price cannot be negative').max(10000000),
  originalPrice: z.coerce.number().min(0).max(10000000).optional(),
  condition: listingConditionSchema,
  location: z.string().trim().min(2, 'Location is required').max(100),
  imageUrl: z.string().trim().max(500).optional(),
  tags: z.array(z.string().trim().max(30)).max(8).optional(),
  sourceEventId: z.string().trim().max(80).optional(),
});

export const updateListingSchema = createListingSchema.partial().extend({
  status: z.enum(['available', 'reserved', 'sold', 'archived']).optional(),
});

export const createRouteSchema = z.object({
  origin: z.string().trim().min(2).max(80),
  destination: z.string().trim().min(2).max(80),
  stops: z.array(z.string().trim().max(80)).max(8).optional(),
  travelDate: z.string().trim().min(4).max(30),
  availableCapacity: z.enum(['small', 'medium', 'large']),
  maxWeightKg: z.coerce.number().positive().max(100).default(10),
  preferredCategories: z.array(z.string().trim().max(60)).max(8).optional(),
  deliveryFee: z.coerce.number().min(0).max(50000),
  notes: z.string().trim().max(400).optional(),
});

export const createDeliverySchema = z.object({
  pickupLocation: z.string().trim().min(2).max(80),
  destination: z.string().trim().min(2).max(80),
  preferredDate: z.string().trim().min(4).max(30),
  itemDetails: z.string().trim().min(3).max(400),
  packageSize: z.enum(['small', 'medium', 'large']),
  category: z.string().trim().min(2).max(60).default('Gifts & Decor'),
  deliveryFee: z.coerce.number().min(0).max(50000),
  routeId: z.string().trim().max(80).optional(),
  listingId: z.string().trim().max(80).optional(),
  eventId: z.string().trim().max(80).optional(),
  itemId: z.string().trim().max(80).optional(),
});

export const otpConfirmSchema = z.object({
  otp: z.string().trim().regex(/^\d{6}$/, 'OTP must be a 6-digit code'),
});

export const createReportSchema = z.object({
  targetType: z.enum(['listing', 'celebration', 'user']),
  targetId: z.string().trim().min(2).max(80),
  reason: z.string().trim().min(3).max(160),
  details: z.string().trim().max(600).optional(),
});

export const resolveReportSchema = z.object({
  status: z.enum(['resolved', 'dismissed']),
  adminNote: z.string().trim().max(400).optional(),
  archiveTarget: z.boolean().optional(),
});

export const uploadImageSchema = z.object({
  fileName: z.string().trim().min(1).max(160),
  contentType: z.enum(['image/png', 'image/jpeg', 'image/webp', 'image/gif']),
  dataBase64: z.string().min(8),
});
