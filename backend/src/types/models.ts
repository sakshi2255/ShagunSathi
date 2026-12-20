export type UserRole = 'host' | 'guest' | 'seller' | 'traveller' | 'admin';

export type CelebrationCategory =
  | 'wedding'
  | 'birthday'
  | 'anniversary'
  | 'diwali'
  | 'christmas'
  | 'housewarming'
  | 'baby_shower'
  | 'festival'
  | 'engagement'
  | 'graduation'
  | 'other';

export type FulfilmentMode = 'new' | 'pre_owned' | 'either' | 'contribution';
export type ItemPriority = 'essential' | 'high' | 'medium' | 'nice_to_have';
export type ItemStatus = 'available' | 'reserved' | 'partially_funded' | 'funded' | 'fulfilled';

export type ListingCondition = 'brand_new' | 'like_new' | 'gently_used' | 'used' | 'needs_repair';
export type ListingStatus = 'available' | 'reserved' | 'sold' | 'archived';

export type PackageSize = 'small' | 'medium' | 'large';
export type DeliveryStatus = 'requested' | 'accepted' | 'picked_up' | 'delivered' | 'cancelled';

export interface BaseRecord {
  PK: string;
  SK: string;
  GSI1PK?: string;
  GSI1SK?: string;
  GSI2PK?: string;
  GSI2SK?: string;
  entityType: string;
  ttl?: number;
  createdAt: string;
  updatedAt: string;
}

export interface UserRecord extends BaseRecord {
  entityType: 'User';
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  roles: UserRole[];
  city?: string;
  phone?: string;
  bio?: string;
  avatarUrl?: string;
  isDemo?: boolean;
}

export type PublicUser = Omit<UserRecord, 'PK' | 'SK' | 'GSI1PK' | 'GSI1SK' | 'GSI2PK' | 'GSI2SK' | 'passwordHash' | 'entityType' | 'ttl'>;

export type CelebrationVisibility = 'public' | 'unlisted' | 'private';
export type ContributionAccessMode = 'open' | 'invited_only' | 'disabled';
export type GuestCategory =
  | 'brides_family'
  | 'grooms_family'
  | 'friends'
  | 'relatives'
  | 'colleagues'
  | 'other';
export type GuestStatus = 'invited' | 'accepted' | 'pending' | 'access_requested' | 'approved' | 'rejected';

export interface CelebrationRecord extends BaseRecord {
  entityType: 'Celebration';
  id: string;
  hostId: string;
  hostName: string;
  title: string;
  description: string;
  category: CelebrationCategory;
  eventDate: string;
  eventTime?: string;
  venue: string;
  city: string;
  coverImageUrl?: string;
  visibility: CelebrationVisibility;
  contributionAccess: ContributionAccessMode;
  invitationToken?: string;
  invitationLinkEnabled: boolean;
  welcomeMessage?: string;
  slug: string;
  status: 'active' | 'completed' | 'archived';
  isDemo?: boolean;
}

export interface GuestRecord extends BaseRecord {
  entityType: 'Guest';
  id: string;
  eventId: string;
  fullName: string;
  email?: string;
  phone?: string;
  category: GuestCategory;
  status: GuestStatus;
  canContribute: boolean;
  notes?: string;
  hasAccessed: boolean;
  lastAccessedAt?: string;
  accessCount: number;
  contributionCount: number;
  contributedTotal: number;
  reservationCount: number;
  isDemo?: boolean;
}

export interface AccessRequestRecord extends BaseRecord {
  entityType: 'AccessRequest';
  id: string;
  eventId: string;
  fullName: string;
  relationship: string;
  email?: string;
  phone?: string;
  message?: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNote?: string;
  guestId?: string;
  isDemo?: boolean;
}

export interface CelebrationAccessSessionRecord extends BaseRecord {
  entityType: 'CelebrationAccessSession';
  tokenHash: string;
  eventId: string;
  guestId: string;
  guestName: string;
  guestEmail?: string;
  guestPhone?: string;
  canContribute: boolean;
  verificationMode: 'local_demo_verified';
  expiresAt: string;
}

export interface WishlistItemRecord extends BaseRecord {
  entityType: 'WishlistItem';
  id: string;
  eventId: string;
  hostId: string;
  name: string;
  description: string;
  category: string;
  priority: ItemPriority;
  quantity: number;
  targetAmount?: number;
  contributedAmount: number;
  fulfilmentMode: FulfilmentMode;
  imageUrl?: string;
  status: ItemStatus;
  reservedBy?: string;
  reservedByName?: string;
  activeReservationId?: string;
  linkedListingId?: string;
  reservationCount: number;
  isDemo?: boolean;
}

export interface ReservationRecord extends BaseRecord {
  entityType: 'Reservation';
  id: string;
  eventId: string;
  eventTitle: string;
  itemId: string;
  itemName: string;
  guestId: string;
  guestName: string;
  linkedListingId?: string;
  note?: string;
  status: 'active' | 'fulfilled' | 'cancelled' | 'expired';
  expiresAt: string;
  fulfilledAt?: string;
  cancelledAt?: string;
  isDemo?: boolean;
}

export interface ContributionRecord extends BaseRecord {
  entityType: 'Contribution';
  id: string;
  eventId: string;
  eventTitle: string;
  itemId: string;
  itemName: string;
  contributorId: string;
  contributorName: string;
  amount: number;
  message?: string;
  idempotencyKey: string;
  status: 'completed' | 'refunded_demo';
  simulated: true;
  isDemo?: boolean;
}

export interface MarketplaceListingRecord extends BaseRecord {
  entityType: 'MarketplaceListing';
  id: string;
  sellerId: string;
  sellerName: string;
  title: string;
  description: string;
  category: string;
  price: number;
  originalPrice?: number;
  condition: ListingCondition;
  location: string;
  imageUrl?: string;
  tags: string[];
  status: ListingStatus;
  reservedBy?: string;
  reservedByName?: string;
  reservedForEventId?: string;
  reservedForItemId?: string;
  sourceEventId?: string;
  relistedCount: number;
  isDemo?: boolean;
}

export interface TravellerRouteRecord extends BaseRecord {
  entityType: 'TravellerRoute';
  id: string;
  travellerId: string;
  travellerName: string;
  origin: string;
  destination: string;
  stops: string[];
  travelDate: string;
  availableCapacity: PackageSize;
  maxWeightKg: number;
  preferredCategories: string[];
  deliveryFee: number;
  notes?: string;
  status: 'active' | 'completed' | 'cancelled';
  isDemo?: boolean;
}

export interface DeliveryRecord extends BaseRecord {
  entityType: 'Delivery';
  id: string;
  requesterId: string;
  requesterName: string;
  travellerId?: string;
  travellerName?: string;
  routeId?: string;
  listingId?: string;
  eventId?: string;
  itemId?: string;
  pickupLocation: string;
  destination: string;
  preferredDate: string;
  itemDetails: string;
  packageSize: PackageSize;
  category: string;
  deliveryFee: number;
  matchScore?: number;
  matchExplanation?: string[];
  status: DeliveryStatus;
  pickupOtp?: string;
  deliveryOtp?: string;
  pickupConfirmedAt?: string;
  deliveredAt?: string;
  simulated: true;
  isDemo?: boolean;
}

export interface NotificationRecord extends BaseRecord {
  entityType: 'Notification';
  id: string;
  userId: string;
  type:
    | 'reservation_created'
    | 'reservation_released'
    | 'contribution_received'
    | 'listing_reserved'
    | 'listing_sold'
    | 'delivery_requested'
    | 'delivery_accepted'
    | 'delivery_picked_up'
    | 'delivery_completed'
    | 'report_updated'
    | 'access_requested'
    | 'access_approved'
    | 'access_rejected';
  title: string;
  message: string;
  link?: string;
  read: boolean;
}

export interface ReportRecord extends BaseRecord {
  entityType: 'Report';
  id: string;
  reporterId: string;
  reporterName: string;
  targetType: 'listing' | 'celebration' | 'user';
  targetId: string;
  targetTitle: string;
  reason: string;
  details?: string;
  status: 'open' | 'resolved' | 'dismissed';
  adminNote?: string;
  resolvedBy?: string;
  resolvedAt?: string;
}

export interface IdempotencyRecord extends BaseRecord {
  entityType: 'Idempotency';
  key: string;
  response: unknown;
}
