import { Link } from 'react-router-dom';
import { MapPin, RefreshCw, Sparkles } from 'lucide-react';
import type { MarketplaceListing } from '../types';
import { CONDITION_LABELS, formatINR, productFallbackImage, resolveImageUrl } from '../utils/constants';
import { Badge, Card, StatusPill } from './ui';

export function ProductCard({
  listing,
  compact = false,
  action,
}: {
  listing: MarketplaceListing;
  compact?: boolean;
  action?: React.ReactNode;
}) {
  const img = resolveImageUrl(listing.imageUrl) || productFallbackImage(listing.category, listing.title);
  const savings =
    listing.originalPrice && listing.originalPrice > listing.price
      ? Math.round(((listing.originalPrice - listing.price) / listing.originalPrice) * 100)
      : 0;

  return (
    <Card hover className="overflow-hidden flex flex-col h-full group">
      <Link to={`/marketplace/${listing.id}`} className="block relative h-44 bg-cream-200 overflow-hidden">
        <img
          src={img}
          alt={listing.title}
          loading="lazy"
          onError={(e) => {
            const el = e.currentTarget;
            if (!el.dataset.fallback) {
              el.dataset.fallback = '1';
              el.src = '/images/gift-hero.jpg';
            }
          }}
          className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-500"
        />
        <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1">
          <Badge tone={listing.condition === 'brand_new' ? 'jamun' : 'leaf'} className="bg-white/95 shadow-sm">
            {CONDITION_LABELS[listing.condition]}
          </Badge>
          {listing.relistedCount > 0 && (
            <Badge tone="mango" className="bg-white/95 shadow-sm">
              <RefreshCw className="h-2.5 w-2.5" /> Relisted
            </Badge>
          )}
        </div>
        {savings >= 10 && (
          <span className="absolute bottom-2.5 right-2.5 bg-leaf-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-full shadow-sm">
            Save {savings}%
          </span>
        )}
      </Link>

      <div className="p-4 flex-1 flex flex-col">
        <div className="flex items-start justify-between gap-2">
          <Link to={`/marketplace/${listing.id}`} className="font-display font-bold text-ink hover:text-jamun-600 transition line-clamp-1">
            {listing.title}
          </Link>
          <StatusPill status={listing.status} />
        </div>

        {!compact && <p className="text-xs text-ink-muted mt-1 line-clamp-2 flex-1">{listing.description}</p>}

        {typeof listing.matchScore === 'number' && (
          <div className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-jamun-700 bg-jamun-50 border border-jamun-200 px-2.5 py-1 rounded-xl">
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
            <span>{listing.matchScore}% match</span>
            {listing.matchReasons?.[0] && <span className="font-normal text-ink-muted truncate">· {listing.matchReasons[0]}</span>}
          </div>
        )}

        <div className="mt-3 pt-3 border-t border-cream-200 flex items-center justify-between gap-2">
          <div>
            <span className="font-display font-extrabold text-lg text-ink">{formatINR(listing.price)}</span>
            {listing.originalPrice && listing.originalPrice > listing.price && (
              <span className="text-xs text-ink-light line-through ml-1.5">{formatINR(listing.originalPrice)}</span>
            )}
          </div>
          <span className="text-xs text-ink-muted flex items-center gap-1 truncate max-w-[115px]">
            <MapPin className="h-3 w-3 shrink-0" /> {listing.location}
          </span>
        </div>

        {action && <div className="mt-3">{action}</div>}
      </div>
    </Card>
  );
}
