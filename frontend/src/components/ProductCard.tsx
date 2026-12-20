import { Link } from 'react-router-dom';
import { MapPin, RefreshCw, Sparkles, Tag } from 'lucide-react';
import type { MarketplaceListing } from '../types';
import { CONDITION_LABELS, formatINR, resolveImageUrl } from '../utils/constants';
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
  const img = resolveImageUrl(listing.imageUrl);
  const savings =
    listing.originalPrice && listing.originalPrice > listing.price
      ? Math.round(((listing.originalPrice - listing.price) / listing.originalPrice) * 100)
      : 0;

  return (
    <Card hover className="overflow-hidden flex flex-col h-full">
      <Link to={`/marketplace/${listing.id}`} className="block relative h-36 bg-gradient-to-br from-cream-200 via-mango-50 to-leaf-50 overflow-hidden">
        {img ? (
          <img src={img} alt={listing.title} className="h-full w-full object-cover" />
        ) : (
          <div className="h-full w-full flex flex-col items-center justify-center text-jamun-500/70 gap-1">
            <Tag className="h-8 w-8" />
            <span className="text-[11px] font-semibold uppercase tracking-wide">{listing.category}</span>
          </div>
        )}
        <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1">
          <Badge tone={listing.condition === 'brand_new' ? 'jamun' : 'leaf'} className="bg-white/95">
            {CONDITION_LABELS[listing.condition]}
          </Badge>
          {listing.relistedCount > 0 && (
            <Badge tone="mango" className="bg-white/95">
              <RefreshCw className="h-2.5 w-2.5" /> Relisted
            </Badge>
          )}
        </div>
        {savings >= 10 && (
          <span className="absolute bottom-2.5 right-2.5 bg-leaf-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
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
