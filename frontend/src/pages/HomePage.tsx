import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Gift,
  HeartHandshake,
  Recycle,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Truck,
} from 'lucide-react';
import { apiRequest } from '../services/api';
import type { Celebration, MarketplaceListing } from '../types';
import { CELEBRATION_CATEGORIES, formatINR } from '../utils/constants';
import { CelebrationCard } from '../components/CelebrationCard';
import { ProductCard } from '../components/ProductCard';
import { Badge, Button, Card, Skeleton } from '../components/ui';

export function HomePage() {
  const { data: stats } = useQuery({
    queryKey: ['public-stats'],
    queryFn: () =>
      apiRequest<{
        activeCelebrations: number;
        totalWishlistItems: number;
        giftsProtected: number;
        availableListings: number;
        preOwnedListings: number;
        completedDeliveries: number;
        totalSimulatedContributions: number;
      }>('/stats/public'),
  });

  const { data: celData, isLoading: celLoading } = useQuery({
    queryKey: ['celebrations', 'featured'],
    queryFn: () => apiRequest<{ celebrations: Celebration[] }>('/celebrations'),
  });

  const { data: mktData, isLoading: mktLoading } = useQuery({
    queryKey: ['marketplace', 'featured'],
    queryFn: () => apiRequest<{ listings: MarketplaceListing[] }>('/marketplace?status=available'),
  });

  const featuredCelebrations = (celData?.celebrations || []).slice(0, 3);
  const featuredListings = (mktData?.listings || []).slice(0, 3);

  const lifecycle = [
    { step: '01', title: 'Plan & Share', desc: 'Create a celebration page for weddings, Diwali, birthdays, housewarmings & more.', icon: Sparkles, color: 'bg-mango-100 text-mango-700' },
    { step: '02', title: 'Zero Duplicates', desc: 'Atomic reservations ensure two guests never accidentally buy the same gift.', icon: ShieldCheck, color: 'bg-gulabi-100 text-gulabi-600' },
    { step: '03', title: 'Reuse & Relist', desc: 'Fulfil wishes with pre-owned gems & relist decor after your celebration.', icon: Recycle, color: 'bg-leaf-100 text-leaf-700' },
    { step: '04', title: 'Shared Delivery', desc: 'Match celebration packages with verified-style community travellers on the route.', icon: Truck, color: 'bg-jamun-100 text-jamun-700' },
  ];

  return (
    <div className="space-y-14">
      {/* HERO */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-cream-50 via-mango-50 to-gulabi-50 border border-cream-200 shadow-warm festive-dots px-6 py-10 sm:px-12 sm:py-16">
        <div className="absolute -top-16 -right-16 h-64 w-64 rounded-full bg-mango-300/25 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-20 -left-16 h-64 w-64 rounded-full bg-jamun-400/20 blur-3xl pointer-events-none" />

        <div className="relative grid lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-5">
            <Badge tone="jamun" className="bg-white/90">
              <Sparkles className="h-3 w-3" /> Winter Hacks 2026 · Complete Celebration Lifecycle
            </Badge>
            <h1 className="text-4xl sm:text-5xl lg:text-[3.4rem] font-display font-extrabold text-ink leading-[1.08]">
              Gifts that matter.
              <br />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-mango-500 via-gulabi-500 to-jamun-500">
                Things that live on.
              </span>
            </h1>
            <p className="text-base sm:text-lg text-ink-soft max-w-xl leading-relaxed">
              <strong>ShagunSaathi</strong> connects collaborative wishlists, duplicate-gift protection,
              group goals, a pre-owned celebration marketplace, and community-powered delivery in one joyful hub.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Link to="/celebrations/new">
                <Button size="lg" icon={<Gift className="h-5 w-5" />}>
                  Start a Celebration
                </Button>
              </Link>
              <Link to="/marketplace">
                <Button size="lg" variant="outline" icon={<ShoppingBag className="h-5 w-5" />}>
                  Browse Marketplace
                </Button>
              </Link>
            </div>
            <div className="flex flex-wrap gap-2 pt-2">
              {CELEBRATION_CATEGORIES.slice(0, 7).map((cat) => (
                <Link
                  key={cat.value}
                  to={`/celebrations?category=${cat.value}`}
                  className="text-xs font-semibold bg-white/80 hover:bg-white border border-cream-200 px-3 py-1 rounded-full text-ink-soft transition"
                >
                  {cat.emoji} {cat.label}
                </Link>
              ))}
            </div>
          </div>

          {/* Live stats bento card */}
          <div className="lg:col-span-5 grid grid-cols-2 gap-3.5">
            <Card className="p-4 bg-white/90 backdrop-blur-sm">
              <p className="text-xs font-semibold text-ink-muted">Live Celebrations</p>
              <p className="text-3xl font-display font-extrabold text-mango-600 mt-1">
                {stats ? stats.activeCelebrations : '—'}
              </p>
              <p className="text-[11px] text-ink-muted mt-0.5">Public shareable hubs</p>
            </Card>
            <Card className="p-4 bg-white/90 backdrop-blur-sm">
              <p className="text-xs font-semibold text-ink-muted">Wishlist Items</p>
              <p className="text-3xl font-display font-extrabold text-gulabi-500 mt-1">
                {stats ? stats.totalWishlistItems : '—'}
              </p>
              <p className="text-[11px] text-ink-muted mt-0.5">Atomic lock protected</p>
            </Card>
            <Card className="p-4 bg-white/90 backdrop-blur-sm">
              <p className="text-xs font-semibold text-ink-muted">Pre-owned Finds</p>
              <p className="text-3xl font-display font-extrabold text-leaf-600 mt-1">
                {stats ? stats.preOwnedListings : '—'}
              </p>
              <p className="text-[11px] text-ink-muted mt-0.5">Ready to live on</p>
            </Card>
            <Card className="p-4 bg-white/90 backdrop-blur-sm">
              <p className="text-xs font-semibold text-ink-muted">Group Shagun (Demo)</p>
              <p className="text-2xl font-display font-extrabold text-jamun-600 mt-1">
                {stats ? formatINR(stats.totalSimulatedContributions) : '—'}
              </p>
              <p className="text-[11px] text-ink-muted mt-0.5">Simulated contributions</p>
            </Card>
            <Card className="col-span-2 p-4 bg-gradient-to-r from-jamun-500 to-jamun-600 text-white border-none">
              <div className="flex items-center gap-3">
                <HeartHandshake className="h-7 w-7 text-mango-300 shrink-0" />
                <div>
                  <p className="font-display font-bold text-sm">Har celebration ka apna Saathi!</p>
                  <p className="text-xs text-jamun-100">
                    All live metrics above are calculated directly from persistent storage.
                  </p>
                </div>
              </div>
            </Card>
          </div>
        </div>
      </section>

      {/* LIFECYCLE */}
      <section>
        <div className="text-center max-w-2xl mx-auto mb-8">
          <p className="text-xs font-bold uppercase tracking-wider text-jamun-500">One Connected Lifecycle</p>
          <h2 className="text-2xl sm:text-3xl font-display font-extrabold text-ink mt-1">
            From invitation to second life — zero waste
          </h2>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {lifecycle.map(({ step, title, desc, icon: Icon, color }) => (
            <Card key={step} className="p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <div className={`p-2.5 rounded-2xl ${color}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <span className="font-display font-extrabold text-2xl text-cream-300">{step}</span>
              </div>
              <h3 className="font-display font-bold text-ink">{title}</h3>
              <p className="text-xs text-ink-muted leading-relaxed">{desc}</p>
            </Card>
          ))}
        </div>
      </section>

      {/* FEATURED CELEBRATIONS */}
      <section>
        <div className="flex items-end justify-between gap-4 mb-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-mango-600">Community Celebrations</p>
            <h2 className="text-2xl font-display font-extrabold text-ink">Active wishlists right now</h2>
          </div>
          <Link to="/celebrations" className="text-sm font-semibold text-jamun-600 hover:underline inline-flex items-center gap-1">
            View all <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        {celLoading ? (
          <div className="grid md:grid-cols-3 gap-5">
            {[1, 2, 3].map((i) => <Skeleton key={i} className="h-72" />)}
          </div>
        ) : featuredCelebrations.length > 0 ? (
          <div className="grid md:grid-cols-3 gap-5">
            {featuredCelebrations.map((c) => <CelebrationCard key={c.id} celebration={c} />)}
          </div>
        ) : (
          <Card className="p-8 text-center text-sm text-ink-muted">
            No public celebrations yet. <Link to="/celebrations/new" className="text-jamun-600 font-semibold underline">Create the first one!</Link>
          </Card>
        )}
      </section>

      {/* FEATURED MARKETPLACE */}
      <section>
        <div className="flex items-end justify-between gap-4 mb-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-leaf-600">Pre-owned & New Treasures</p>
            <h2 className="text-2xl font-display font-extrabold text-ink">Ready to fulfil a wish</h2>
          </div>
          <Link to="/marketplace" className="text-sm font-semibold text-jamun-600 hover:underline inline-flex items-center gap-1">
            Explore marketplace <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        {mktLoading ? (
          <div className="grid md:grid-cols-3 gap-5">
            {[1, 2, 3].map((i) => <Skeleton key={i} className="h-64" />)}
          </div>
        ) : featuredListings.length > 0 ? (
          <div className="grid md:grid-cols-3 gap-5">
            {featuredListings.map((l) => <ProductCard key={l.id} listing={l} />)}
          </div>
        ) : (
          <Card className="p-8 text-center text-sm text-ink-muted">
            No marketplace listings available yet.
          </Card>
        )}
      </section>
    </div>
  );
}
