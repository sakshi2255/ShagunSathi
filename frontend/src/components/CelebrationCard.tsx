import { Link } from 'react-router-dom';
import { CalendarDays, EyeOff, Globe2, Lock, MapPin, ArrowRight } from 'lucide-react';
import type { Celebration } from '../types';
import { categoryMeta, celebrationFallbackImage, formatDate, resolveImageUrl, VISIBILITY_META } from '../utils/constants';
import { Badge, Card, ProgressBar } from './ui';

export function CelebrationCard({ celebration }: { celebration: Celebration }) {
  const meta = categoryMeta(celebration.category);
  const cover = resolveImageUrl(celebration.coverImageUrl) || celebrationFallbackImage(celebration.category);
  const summary = celebration.summary;
  const vis = VISIBILITY_META[celebration.visibility] || VISIBILITY_META.public;
  const VisIcon = celebration.visibility === 'private' ? Lock : celebration.visibility === 'unlisted' ? EyeOff : Globe2;

  return (
    <Link to={`/celebrations/${celebration.slug}`} className="block group">
      <Card hover className="overflow-hidden h-full flex flex-col">
        <div className="relative h-44 bg-cream-200 overflow-hidden">
          <img
            src={cover}
            alt={celebration.title}
            loading="lazy"
            onError={(e) => {
              const img = e.currentTarget;
              if (!img.dataset.fallback) {
                img.dataset.fallback = '1';
                img.src = '/images/gift-hero.jpg';
              }
            }}
            className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-500"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-ink/45 via-transparent to-transparent" />
          <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
            <Badge tone="cream" className="bg-white/95 backdrop-blur-sm border-white shadow-sm">
              {meta.label}
            </Badge>
            <Badge tone={vis.tone} className="bg-white/95 backdrop-blur-sm shadow-sm">
              <VisIcon className="h-3 w-3" /> {vis.label}
            </Badge>
          </div>
          {celebration.isDemo && (
            <span className="absolute top-3 right-3 text-[10px] font-bold uppercase tracking-wider bg-ink/70 text-white px-2 py-0.5 rounded-full">
              Demo
            </span>
          )}
        </div>

        <div className="p-4 sm:p-5 flex-1 flex flex-col">
          <h3 className="font-display font-bold text-lg text-ink group-hover:text-jamun-600 transition line-clamp-1">
            {celebration.title}
          </h3>
          <p className="text-xs text-ink-muted mt-1 line-clamp-2 flex-1">{celebration.description}</p>

          <div className="mt-3 space-y-1 text-xs text-ink-soft">
            <p className="flex items-center gap-1.5">
              <CalendarDays className="h-3.5 w-3.5 text-mango-600 shrink-0" />
              {formatDate(celebration.eventDate)} {celebration.eventTime ? `· ${celebration.eventTime}` : ''}
            </p>
            <p className="flex items-center gap-1.5 truncate">
              <MapPin className="h-3.5 w-3.5 text-gulabi-500 shrink-0" />
              <span className="truncate">{celebration.venue}, {celebration.city}</span>
            </p>
          </div>

          {summary && (
            <div className="mt-4 pt-3 border-t border-cream-200">
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-semibold text-ink">
                  {summary.totalItems} {summary.totalItems === 1 ? 'wish' : 'wishes'}
                </span>
                <span className="text-leaf-600 font-bold">{summary.completionPercent}% ready</span>
              </div>
              <ProgressBar value={summary.completionPercent} color="leaf" />
            </div>
          )}

          <div className="mt-3 flex items-center justify-between text-xs font-semibold text-jamun-600">
            <span>By {celebration.hostName}</span>
            <span className="inline-flex items-center gap-1 group-hover:translate-x-0.5 transition">
              View wishlist <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </div>
        </div>
      </Card>
    </Link>
  );
}
