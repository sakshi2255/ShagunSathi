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

export interface User {
  id: string;
  name: string;
  email: string;
  roles: UserRole[];
  city?: string;
  phone?: string;
  bio?: string;
  avatarUrl?: string;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CelebrationSummary {
  totalItems: number;
  availableItems: number;
  reservedItems: number;
  fulfilledItems: number;
  goalTotal: number;
  contributedTotal: number;
  completionPercent: number;
}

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

export interface GuestMetrics {
  totalInvited: number;
  accessedCount: number;
  pendingInvitations: number;
  approvedGuests: number;
  pendingAccessRequests: number;
  rejectedCount: number;
  contributedGuestCount: number;
}

export interface GuestRecord {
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
  createdAt: string;
}

export interface AccessRequestRecord {
  id: string;
  eventId: string;
  fullName: string;
  relationship: string;
  email?: string;
  phone?: string;
  message?: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedAt?: string;
  reviewNote?: string;
  guestId?: string;
  createdAt: string;
}

export interface Celebration {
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
  createdAt: string;
  updatedAt: string;
  accessGranted?: boolean;
  accessRole?: 'host' | 'admin' | 'guest' | 'visitor' | 'restricted';
  canContribute?: boolean;
  requiresInvitation?: boolean;
  guestSession?: { id: string; fullName: string; category: string; status: string; canContribute: boolean };
  summary?: CelebrationSummary;
  guestMetrics?: GuestMetrics;
  items?: WishlistItem[];
  contributions?: Contribution[];
}

export interface WishlistItem {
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
  createdAt: string;
  updatedAt: string;
}

export interface Reservation {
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
  createdAt: string;
}

export interface Contribution {
  id: string;
  eventId: string;
  eventTitle: string;
  itemId: string;
  itemName: string;
  contributorId: string;
  contributorName: string;
  amount: number;
  message?: string;
  status: 'completed' | 'refunded_demo';
  simulated: true;
  createdAt: string;
}

export interface MarketplaceListing {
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
  createdAt: string;
  updatedAt: string;
  matchScore?: number;
  matchReasons?: string[];
}

export interface TravellerRoute {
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
  createdAt: string;
}

export interface RouteMatchResult {
  route: TravellerRoute;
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

export interface Delivery {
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
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  type: string;
  title: string;
  message: string;
  link?: string;
  read: boolean;
  createdAt: string;
}

export interface ReportItem {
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
  createdAt: string;
}
