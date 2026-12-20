import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Plus, Search, ShoppingBag } from 'lucide-react';
import { apiRequest } from '../services/api';
import type { MarketplaceListing } from '../types';
import { CONDITION_LABELS, ITEM_CATEGORIES } from '../utils/constants';
import { ProductCard } from '../components/ProductCard';
import { Button, EmptyState, ErrorState, PageHeader, Select, Skeleton } from '../components/ui';

export function MarketplacePage() {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [condition, setCondition] = useState('all');
  const [status, setStatus] = useState('available');
  const [sort, setSort] = useState('newest');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['marketplace', search, category, condition, status, sort],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (category !== 'all') qs.set('category', category);
      if (condition !== 'all') qs.set('condition', condition);
      if (status !== 'all') qs.set('status', status);
      qs.set('sort', sort);
      return apiRequest<{ listings: MarketplaceListing[] }>(`/marketplace?${qs.toString()}`);
    },
  });

  const listings = data?.listings || [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Circular Celebration Economy"
        title="Pre-owned & New Marketplace"
        subtitle="Give unused gifts and festive decor a joyful second life. Connect listings directly to celebration wishlists."
        actions={
          <Link to="/marketplace/new">
            <Button variant="leaf" icon={<Plus className="h-4 w-4" />}>
              List a Product
            </Button>
          </Link>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 bg-white p-4 rounded-2xl border border-cream-200 shadow-card">
        <div className="relative md:col-span-4">
          <Search className="h-4 w-4 text-ink-light absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search lamps, brassware, toys, city..."
            className="w-full rounded-xl border border-cream-300 bg-cream-50/50 pl-10 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-mango-400"
          />
        </div>
        <div className="md:col-span-2">
          <Select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category">
            <option value="all">All categories</option>
            {ITEM_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </Select>
        </div>
        <div className="md:col-span-2">
          <Select value={condition} onChange={(e) => setCondition(e.target.value)} aria-label="Condition">
            <option value="all">Any condition</option>
            {Object.entries(CONDITION_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </div>
        <div className="md:col-span-2">
          <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Availability">
            <option value="available">Available</option>
            <option value="all">All statuses</option>
            <option value="reserved">Reserved</option>
            <option value="sold">Sold</option>
          </Select>
        </div>
        <div className="md:col-span-2">
          <Select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort by">
            <option value="newest">Newest first</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </Select>
        </div>
      </div>

      {error ? (
        <ErrorState message={error instanceof Error ? error.message : 'Unable to load marketplace.'} onRetry={() => void refetch()} />
      ) : isLoading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3, 4, 5, 6].map((i) => <Skeleton key={i} className="h-64" />)}
        </div>
      ) : listings.length === 0 ? (
        <EmptyState
          icon={<ShoppingBag className="h-6 w-6" />}
          title="No listings match your filters"
          description="Try widening your search criteria or be the first to list a celebration treasure!"
          action={<Link to="/marketplace/new"><Button variant="leaf">Create listing</Button></Link>}
        />
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {listings.map((l) => <ProductCard key={l.id} listing={l} />)}
        </div>
      )}
    </div>
  );
}
