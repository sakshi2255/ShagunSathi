import type { CelebrationCategory, FulfilmentMode, ListingCondition } from '../types';

export const CELEBRATION_CATEGORIES: Array<{ value: CelebrationCategory; label: string; emoji: string; gradient: string }> = [
  { value: 'wedding', label: 'Wedding', emoji: '💍', gradient: 'from-gulabi-100 via-mango-50 to-jamun-100' },
  { value: 'birthday', label: 'Birthday', emoji: '🎂', gradient: 'from-mango-100 via-cream-100 to-gulabi-100' },
  { value: 'anniversary', label: 'Anniversary', emoji: '🥂', gradient: 'from-jamun-100 via-gulabi-50 to-mango-100' },
  { value: 'diwali', label: 'Diwali', emoji: '🪔', gradient: 'from-mango-200 via-mango-100 to-gulabi-100' },
  { value: 'christmas', label: 'Christmas', emoji: '🎄', gradient: 'from-leaf-100 via-cream-100 to-gulabi-100' },
  { value: 'housewarming', label: 'Housewarming', emoji: '🏡', gradient: 'from-leaf-100 via-mango-50 to-cream-200' },
  { value: 'baby_shower', label: 'Baby Shower', emoji: '🍼', gradient: 'from-gulabi-100 via-cream-50 to-leaf-50' },
  { value: 'festival', label: 'Festival', emoji: '🎊', gradient: 'from-mango-100 via-jamun-100 to-gulabi-100' },
  { value: 'engagement', label: 'Engagement', emoji: '💐', gradient: 'from-gulabi-100 via-jamun-50 to-cream-100' },
  { value: 'graduation', label: 'Graduation', emoji: '🎓', gradient: 'from-jamun-100 via-cream-100 to-leaf-100' },
  { value: 'other', label: 'Other Event', emoji: '✨', gradient: 'from-cream-200 via-mango-50 to-jamun-50' },
];

export const ITEM_CATEGORIES = [
  'Home & Decor',
  'Kitchen & Dining',
  'Lighting & Decor',
  'Festive Decor',
  'Appliances',
  'Kids & Toys',
  'Books & Games',
  'Fashion & Accessories',
  'Experiences',
  'Gifts & Decor',
  'Other',
];

export const CONDITION_LABELS: Record<ListingCondition, string> = {
  brand_new: 'Brand New',
  like_new: 'Like New',
  gently_used: 'Gently Used',
  used: 'Used',
  needs_repair: 'Needs Repair',
};

export const FULFILMENT_LABELS: Record<FulfilmentMode, string> = {
  new: 'New Only',
  pre_owned: 'Pre-owned Preferred',
  either: 'New or Pre-owned',
  contribution: 'Group Goal',
};

export const DEMO_ACCOUNTS = [
  { role: 'Host', email: 'host@shagunsaathi.demo', name: 'Ananya Sharma', color: 'bg-mango-100 text-mango-700 border-mango-300' },
  { role: 'Guest', email: 'guest@shagunsaathi.demo', name: 'Rohan Kulkarni', color: 'bg-gulabi-100 text-gulabi-600 border-gulabi-300' },
  { role: 'Seller', email: 'seller@shagunsaathi.demo', name: 'Meera Patel', color: 'bg-leaf-100 text-leaf-700 border-leaf-300' },
  { role: 'Traveller', email: 'traveller@shagunsaathi.demo', name: 'Kabir Verma', color: 'bg-jamun-100 text-jamun-700 border-jamun-300' },
  { role: 'Admin', email: 'admin@shagunsaathi.demo', name: 'Saathi Admin', color: 'bg-ink/10 text-ink border-ink/25' },
];

export function formatINR(amount: number | undefined | null): string {
  const n = Number(amount ?? 0);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: n % 1 === 0 ? 0 : 2,
  }).format(n);
}

export function formatDate(dateStr: string | undefined): string {
  if (!dateStr) return 'TBD';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function categoryMeta(cat: CelebrationCategory | string) {
  return CELEBRATION_CATEGORIES.find((c) => c.value === cat) || CELEBRATION_CATEGORIES[CELEBRATION_CATEGORIES.length - 1];
}

export const VISIBILITY_META = {
  public: {
    label: 'Public',
    tone: 'leaf' as const,
    description: 'Appears in public Celebrations & search. Anyone can view the celebration page.',
  },
  unlisted: {
    label: 'Unlisted',
    tone: 'mango' as const,
    description: 'Hidden from public listings. Only people with your share link can open it.',
  },
  private: {
    label: 'Private',
    tone: 'jamun' as const,
    description: 'Hidden & locked. Only invited approved guests and the host can view the wishlist.',
  },
};

export const CONTRIBUTION_ACCESS_META = {
  open: {
    label: 'Open Contributions',
    description: 'Anyone who can view the celebration page can reserve gifts or contribute.',
  },
  invited_only: {
    label: 'Invited Guests Only',
    description: 'Only approved guests on your guest list can reserve gifts or contribute.',
  },
  disabled: {
    label: 'Contributions Disabled',
    description: 'View-only mode. Guests cannot reserve gifts or make contributions right now.',
  },
};

export const GUEST_CATEGORY_LABELS: Record<string, string> = {
  brides_family: "Bride's family",
  grooms_family: "Groom's family",
  friends: 'Friends',
  relatives: 'Relatives',
  colleagues: 'Colleagues',
  other: 'Other',
};

export const GUEST_STATUS_LABELS: Record<string, string> = {
  invited: 'Invited',
  accepted: 'Accepted',
  pending: 'Pending',
  access_requested: 'Access requested',
  approved: 'Approved',
  rejected: 'Rejected',
};

export function celebrationFallbackImage(category: string): string {
  switch (category) {
    case 'wedding':
    case 'engagement':
      return '/images/celebration-wedding.jpg';
    case 'diwali':
    case 'festival':
      return '/images/celebration-diwali.jpg';
    case 'birthday':
    case 'baby_shower':
    case 'graduation':
      return '/images/celebration-birthday.jpg';
    case 'christmas':
      return '/images/celebration-christmas.jpg';
    case 'housewarming':
    case 'anniversary':
      return '/images/celebration-housewarming.jpg';
    default:
      return '/images/gift-hero.jpg';
  }
}

export function productFallbackImage(category: string, title = ''): string {
  const hay = `${category} ${title}`.toLowerCase();
  if (hay.includes('urli') || hay.includes('diya') || hay.includes('brass') && hay.includes('lamp')) {
    return '/images/product-brass-urli.jpg';
  }
  if (hay.includes('coffee') || hay.includes('tumbler') || hay.includes('davara')) {
    return '/images/product-filter-coffee.jpg';
  }
  if (hay.includes('copper') || hay.includes('bowl') || hay.includes('kitchen')) {
    return '/images/product-copper-bowls.jpg';
  }
  if (hay.includes('light') || hay.includes('fairy') || hay.includes('lantern')) {
    return '/images/product-fairy-lights.jpg';
  }
  if (hay.includes('block') || hay.includes('toy') || hay.includes('kid')) {
    return '/images/product-wooden-blocks.jpg';
  }
  if (hay.includes('toran') || hay.includes('marigold') || hay.includes('drape') || hay.includes('festive')) {
    return '/images/product-marigold-toran.jpg';
  }
  return '/images/gift-hero.jpg';
}

export function resolveImageUrl(url?: string): string | undefined {
  if (!url) return undefined;
  if (url.startsWith('/images/') || url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) {
    return url;
  }
  const base = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/api\/?$/, '');
  return url.startsWith('/') ? `${base}${url}` : url;
}

export function getGuestAccessToken(eventId: string): string | null {
  try {
    return localStorage.getItem(`shagunsaathi_guest_${eventId}`);
  } catch {
    return null;
  }
}

export function setGuestAccessToken(eventId: string, token: string | null): void {
  try {
    if (token) localStorage.setItem(`shagunsaathi_guest_${eventId}`, token);
    else localStorage.removeItem(`shagunsaathi_guest_${eventId}`);
  } catch {
    // ignore storage errors
  }
}
