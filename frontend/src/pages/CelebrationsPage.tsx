import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Plus, Search, Sparkles } from 'lucide-react';
import { apiRequest } from '../services/api';
import type { Celebration } from '../types';
import { CELEBRATION_CATEGORIES } from '../utils/constants';
import { CelebrationCard } from '../components/CelebrationCard';
import { Button, EmptyState, ErrorState, PageHeader, Skeleton } from '../components/ui';

export function CelebrationsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const category = searchParams.get('category') || 'all';

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['celebrations', category, search],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (category !== 'all') qs.set('category', category);
      if (search.trim()) qs.set('search', search.trim());
      return apiRequest<{ celebrations: Celebration[] }>(`/celebrations?${qs.toString()}`);
    },
  });

  const celebrations = data?.celebrations || [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Discover & Celebrate"
        title="Public Celebrations"
        subtitle="Browse shared wishlists across weddings, Diwali, birthdays, housewarmings, and more."
        actions={
          <Link to="/celebrations/new">
            <Button icon={<Plus className="h-4 w-4" />}>Host a Celebration</Button>
          </Link>
        }
      />

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-ink-light absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by title, host, venue, or city..."
            className="w-full rounded-xl border border-cream-300 bg-white pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-mango-400"
          />
        </div>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-thin">
        <button
          type="button"
          onClick={() => setSearchParams({})}
          className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition ${
            category === 'all' ? 'bg-ink text-white border-ink' : 'bg-white text-ink-soft border-cream-300 hover:border-mango-300'
          }`}
        >
          All Events
        </button>
        {CELEBRATION_CATEGORIES.map((c) => (
          <button
            key={c.value}
            type="button"
            onClick={() => setSearchParams({ category: c.value })}
            className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition ${
              category === c.value
                ? 'bg-mango-500 text-white border-mango-500'
                : 'bg-white text-ink-soft border-cream-300 hover:border-mango-300'
            }`}
          >
            {c.emoji} {c.label}
          </button>
        ))}
      </div>

      {error ? (
        <ErrorState message={error instanceof Error ? error.message : 'Failed to load celebrations.'} onRetry={() => void refetch()} />
      ) : isLoading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3, 4, 5, 6].map((i) => <Skeleton key={i} className="h-72" />)}
        </div>
      ) : celebrations.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="h-6 w-6" />}
          title="No matching celebrations"
          description="Try clearing your filters or create your own celebration wishlist!"
          action={<Link to="/celebrations/new"><Button>Create Celebration</Button></Link>}
        />
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {celebrations.map((c) => <CelebrationCard key={c.id} celebration={c} />)}
        </div>
      )}
    </div>
  );
}
