import { getAdapters } from '../adapters/index.js';
import type {
  ListingCondition,
  ListingStatus,
  MarketplaceListingRecord,
  WishlistItemRecord,
} from '../types/models.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import type { AuthContext } from '../utils/http.js';
import { newId, nowIso, roundMoney } from '../utils/id.js';
import { createNotification } from './notification.service.js';

export async function createListing(
  auth: AuthContext,
  input: {
    title: string;
    description: string;
    category: string;
    price: number;
    originalPrice?: number;
    condition: ListingCondition;
    location: string;
    imageUrl?: string;
    tags?: string[];
    sourceEventId?: string;
    isDemo?: boolean;
  },
): Promise<MarketplaceListingRecord> {
  const { db } = getAdapters();
  const now = nowIso();
  const id = newId('lst');
  const record: MarketplaceListingRecord = {
    PK: `LISTING#${id}`,
    SK: 'DETAILS',
    GSI1PK: `SELLER#${auth.userId}`,
    GSI1SK: `CREATED#${now}#${id}`,
    GSI2PK: 'ENTITY#LISTING',
    GSI2SK: `STATUS#available#${now}`,
    entityType: 'MarketplaceListing',
    id,
    sellerId: auth.userId,
    sellerName: auth.name,
    title: input.title,
    description: input.description,
    category: input.category,
    price: roundMoney(input.price),
    originalPrice: input.originalPrice !== undefined ? roundMoney(input.originalPrice) : undefined,
    condition: input.condition,
    location: input.location,
    imageUrl: input.imageUrl,
    tags: input.tags || [],
    status: 'available',
    sourceEventId: input.sourceEventId,
    relistedCount: input.sourceEventId ? 1 : 0,
    isDemo: input.isDemo,
    createdAt: now,
    updatedAt: now,
  };
  await db.put(record);
  return record;
}

export async function listMarketplaceListings(filters: {
  search?: string;
  category?: string;
  condition?: string;
  status?: string;
  minPrice?: number;
  maxPrice?: number;
  sellerId?: string;
  location?: string;
  sort?: string;
  includeArchived?: boolean;
}): Promise<MarketplaceListingRecord[]> {
  const { db } = getAdapters();
  const all = await db.scanByEntity<MarketplaceListingRecord>('MarketplaceListing');
  const q = filters.search?.trim().toLowerCase();
  const loc = filters.location?.trim().toLowerCase();

  const filtered = all.filter((l) => {
    if (!filters.includeArchived && l.status === 'archived') return false;
    if (filters.sellerId && l.sellerId !== filters.sellerId) return false;
    if (filters.status && filters.status !== 'all' && l.status !== filters.status) return false;
    if (filters.category && filters.category !== 'all' && l.category.toLowerCase() !== filters.category.toLowerCase()) {
      return false;
    }
    if (filters.condition && filters.condition !== 'all' && l.condition !== filters.condition) return false;
    if (filters.minPrice !== undefined && !Number.isNaN(filters.minPrice) && l.price < filters.minPrice) return false;
    if (filters.maxPrice !== undefined && !Number.isNaN(filters.maxPrice) && l.price > filters.maxPrice) return false;
    if (loc && !l.location.toLowerCase().includes(loc)) return false;
    if (q) {
      const hay = `${l.title} ${l.description} ${l.category} ${l.location} ${l.tags.join(' ')} ${l.sellerName}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  switch (filters.sort) {
    case 'price_asc':
      filtered.sort((a, b) => a.price - b.price);
      break;
    case 'price_desc':
      filtered.sort((a, b) => b.price - a.price);
      break;
    case 'oldest':
      filtered.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      break;
    default:
      filtered.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      break;
  }

  return filtered;
}

export async function getListingById(listingId: string): Promise<MarketplaceListingRecord> {
  const { db } = getAdapters();
  const record = await db.get<MarketplaceListingRecord>(`LISTING#${listingId}`, 'DETAILS');
  if (!record) throw new NotFoundError('Listing not found.');
  return record;
}

export async function updateListing(
  auth: AuthContext,
  listingId: string,
  updates: Partial<{
    title: string;
    description: string;
    category: string;
    price: number;
    originalPrice: number;
    condition: ListingCondition;
    location: string;
    imageUrl: string;
    tags: string[];
    status: ListingStatus;
  }>,
): Promise<MarketplaceListingRecord> {
  const { db } = getAdapters();
  const existing = await db.get<MarketplaceListingRecord>(`LISTING#${listingId}`, 'DETAILS');
  if (!existing) throw new NotFoundError('Listing not found.');
  if (existing.sellerId !== auth.userId && !auth.roles.includes('admin')) {
    throw new ForbiddenError('Only the seller or an admin can update this listing.');
  }
  const patch: Record<string, unknown> = { ...updates };
  if (updates.status) {
    patch.GSI2SK = `STATUS#${updates.status}#${existing.createdAt}`;
  }
  return db.update<MarketplaceListingRecord>(`LISTING#${listingId}`, 'DETAILS', patch);
}

export async function deleteListing(auth: AuthContext, listingId: string): Promise<void> {
  const { db } = getAdapters();
  const existing = await db.get<MarketplaceListingRecord>(`LISTING#${listingId}`, 'DETAILS');
  if (!existing) throw new NotFoundError('Listing not found.');
  if (existing.sellerId !== auth.userId && !auth.roles.includes('admin')) {
    throw new ForbiddenError('Only the seller or an admin can delete this listing.');
  }
  await db.delete(`LISTING#${listingId}`, 'DETAILS');
}

export async function reserveListing(
  auth: AuthContext,
  listingId: string,
): Promise<MarketplaceListingRecord> {
  const { db } = getAdapters();
  const existing = await db.get<MarketplaceListingRecord>(`LISTING#${listingId}`, 'DETAILS');
  if (!existing) throw new NotFoundError('Listing not found.');

  const updated = await db.update<MarketplaceListingRecord>(
    `LISTING#${listingId}`,
    'DETAILS',
    {
      status: 'reserved',
      reservedBy: auth.userId,
      reservedByName: auth.name,
      GSI2SK: `STATUS#reserved#${existing.createdAt}`,
    },
    {
      mustExist: true,
      equals: { status: 'available' },
      errorMessage: 'This listing is already reserved or sold.',
    },
  );

  if (existing.sellerId !== auth.userId) {
    await createNotification({
      userId: existing.sellerId,
      type: 'listing_reserved',
      title: 'Marketplace listing reserved!',
      message: `${auth.name} reserved "${existing.title}".`,
      link: `/marketplace/${existing.id}`,
    });
  }
  return updated;
}

export async function markListingSold(
  auth: AuthContext,
  listingId: string,
): Promise<MarketplaceListingRecord> {
  const { db } = getAdapters();
  const existing = await db.get<MarketplaceListingRecord>(`LISTING#${listingId}`, 'DETAILS');
  if (!existing) throw new NotFoundError('Listing not found.');
  if (existing.sellerId !== auth.userId && existing.reservedBy !== auth.userId && !auth.roles.includes('admin')) {
    throw new ForbiddenError('You do not have permission to mark this listing as sold.');
  }
  const updated = await db.update<MarketplaceListingRecord>(
    `LISTING#${listingId}`,
    'DETAILS',
    {
      status: 'sold',
      reservedBy: existing.reservedBy || auth.userId,
      reservedByName: existing.reservedByName || auth.name,
      GSI2SK: `STATUS#sold#${existing.createdAt}`,
    },
    {
      mustExist: true,
      in: { status: ['available', 'reserved'] },
      errorMessage: 'This listing has already been sold or archived.',
    },
  );

  if (existing.sellerId !== auth.userId) {
    await createNotification({
      userId: existing.sellerId,
      type: 'listing_sold',
      title: 'Listing marked as sold (demo)',
      message: `"${existing.title}" has been completed by ${auth.name}.`,
      link: `/marketplace/${existing.id}`,
    });
  }
  return updated;
}

export async function relistListing(
  auth: AuthContext,
  listingId: string,
  newPrice?: number,
): Promise<MarketplaceListingRecord> {
  const { db } = getAdapters();
  const existing = await db.get<MarketplaceListingRecord>(`LISTING#${listingId}`, 'DETAILS');
  if (!existing) throw new NotFoundError('Listing not found.');
  if (
    existing.sellerId !== auth.userId &&
    existing.reservedBy !== auth.userId &&
    !auth.roles.includes('admin')
  ) {
    throw new ForbiddenError('Only the owner, buyer, or admin can relist this item.');
  }
  if (existing.status === 'available') {
    throw new ConflictError('This listing is already available.');
  }
  const now = nowIso();
  return db.update<MarketplaceListingRecord>(
    `LISTING#${listingId}`,
    'DETAILS',
    {
      status: 'available',
      sellerId: auth.userId,
      sellerName: auth.name,
      price: newPrice !== undefined ? roundMoney(newPrice) : existing.price,
      reservedBy: undefined,
      reservedByName: undefined,
      reservedForEventId: undefined,
      reservedForItemId: undefined,
      GSI1PK: `SELLER#${auth.userId}`,
      GSI2SK: `STATUS#available#${now}`,
    },
    undefined,
    { relistedCount: 1 },
  );
}

/**
 * Find available marketplace listings that match a celebration wishlist item
 * by category, keywords, and new/pre-owned preference.
 */
export async function findMatchingListingsForItem(
  eventId: string,
  itemId: string,
): Promise<Array<MarketplaceListingRecord & { matchScore: number; matchReasons: string[] }>> {
  const { db } = getAdapters();
  const item = await db.get<WishlistItemRecord>(`EVENT#${eventId}`, `ITEM#${itemId}`);
  if (!item) throw new NotFoundError('Wishlist item not found.');

  const allListings = await db.scanByEntity<MarketplaceListingRecord>('MarketplaceListing');
  const stopWords = new Set(['for', 'the', 'and', 'with', 'set', 'of', 'new', 'old', 'a', 'an', 'in', 'to']);
  const tokens = `${item.name} ${item.description} ${item.category}`
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !stopWords.has(w));

  const scored: Array<MarketplaceListingRecord & { matchScore: number; matchReasons: string[] }> = [];

  for (const listing of allListings) {
    if (listing.status !== 'available') continue;

    // Respect fulfilment mode preference
    if (item.fulfilmentMode === 'new' && listing.condition !== 'brand_new') continue;
    if (item.fulfilmentMode === 'pre_owned' && listing.condition === 'brand_new') continue;

    let score = 0;
    const reasons: string[] = [];

    if (listing.id === item.linkedListingId) {
      score += 50;
      reasons.push('Directly linked by host');
    }

    if (listing.category.toLowerCase() === item.category.toLowerCase()) {
      score += 30;
      reasons.push(`Same category (${listing.category})`);
    }

    const hay = `${listing.title} ${listing.description} ${listing.tags.join(' ')} ${listing.category}`.toLowerCase();
    const matchedWords = Array.from(new Set(tokens.filter((t) => hay.includes(t))));
    if (matchedWords.length > 0) {
      const kwScore = Math.min(40, matchedWords.length * 15);
      score += kwScore;
      reasons.push(`Matches: ${matchedWords.slice(0, 3).join(', ')}`);
    }

    if (item.targetAmount && listing.price <= item.targetAmount) {
      score += 15;
      reasons.push('Within target budget');
    }

    if (item.fulfilmentMode === 'pre_owned' && listing.condition !== 'brand_new') {
      score += 10;
      reasons.push('Eco-friendly pre-owned option');
    }

    if (score >= 25) {
      scored.push({
        ...listing,
        matchScore: Math.min(100, score),
        matchReasons: reasons,
      });
    }
  }

  scored.sort((a, b) => b.matchScore - a.matchScore || a.price - b.price);
  return scored;
}
