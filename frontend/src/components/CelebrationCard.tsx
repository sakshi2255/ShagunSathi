import { Link } from 'react-router-dom';
import { CalendarDays, MapPin, ArrowRight } from 'lucide-react';
import type { Celebration } from '../types';
import { categoryMeta, formatDate, resolveImageUrl } from '../utils/constants';
import { Badge, Card, ProgressBar } from './ui';

export function CelebrationCard({ celebration }: { celebration: Celebration }) {
  const meta = categoryMeta(celebration.category);
  const cover = resolveImageUrl(celebration.coverImageUrl);
  const summary = celebration.summary;

  return (
    <Link to={`/celebrations/${celebration.slug}`} className="block group">
      <Card hover className="overflow-hidden h-full flex flex-col">
        <div className={`relative h-40 bg-gradient-to-br ${meta.gradient} flex items-center justify-center overflow-hidden`}>
          {cover ? (
            <img src={cover} alt={celebration.title} className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300" />
          ) : (
            <span className="text-5xl select-none drop-shadow-sm group-hover:scale-110 transition-transform duration-300">
              {meta.emoji}
            </span>
          )}
          <div className="absolute top-3 left-3 flex gap-1.5">
            <Badge tone="cream" className="bg-white/90 backdrop-blur-sm border-white">
              {meta.emoji} {meta.label}
            </Badge>
            {celebration.visibility === 'private' && <Badge tone="jamun">Private</Badge>}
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
