import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Gift,
  HeartHandshake,
  Lock,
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

const CATEGORY_SHOWCASE = [
  { key: 'wedding', title: 'Weddings', sub: 'Mandaps & registries', img: '/images/celebration-wedding.jpg' },
  { key: 'diwali', title: 'Diwali', sub: 'Diyas & festive decor', img: '/images/celebration-diwali.jpg' },
  { key: 'birthday', title: 'Birthdays', sub: 'Toys & group gifts', img: '/images/celebration-birthday.jpg' },
  { key: 'housewarming', title: 'Housewarming', sub: 'Griha Pravesh homes', img: '/images/celebration-housewarming.jpg' },
  { key: 'christmas', title: 'Christmas', sub: 'Cozy trees & gifting', img: '/images/celebration-christmas.jpg' },
];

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
    { step: '01', title: 'Plan Privately or Publicly', desc: 'Choose Public, Unlisted (link-only), or Private with guest-list & contribution controls.', icon: Lock, color: 'bg-mango-100 text-mango-700' },
    { step: '02', title: 'Zero Duplicate Gifts', desc: 'Atomic reservations ensure two guests never accidentally buy the exact same gift.', icon: ShieldCheck, color: 'bg-gulabi-100 text-gulabi-600' },
    { step: '03', title: 'Reuse & Relist', desc: 'Fulfil wishes with pre-owned gems & relist decor after your celebration ends.', icon: Recycle, color: 'bg-leaf-100 text-leaf-700' },
    { step: '04', title: 'Shared Delivery', desc: 'Match celebration packages with community travellers already headed that way.', icon: Truck, color: 'bg-jamun-100 text-jamun-700' },
  ];

  return (
    <div className="space-y-14">
      {/* HERO WITH REAL PHOTOGRAPH COLLAGE */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-cream-50 via-mango-50 to-gulabi-50 border border-cream-200 shadow-warm festive-dots px-6 py-10 sm:px-10 sm:py-14">
        <div className="absolute -top-16 -right-16 h-64 w-64 rounded-full bg-mango-300/25 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-20 -left-16 h-64 w-64 rounded-full bg-jamun-400/20 blur-3xl pointer-events-none" />

        <div className="relative grid lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 space-y-5">
            <Badge tone="jamun" className="bg-white/95 shadow-sm">
              <Sparkles className="h-3 w-3" /> Winter Hacks 2026 · Privacy-First Gifting
            </Badge>
            <h1 className="text-4xl sm:text-5xl font-display font-extrabold text-ink leading-[1.08]">
              Gifts that matter.
              <br />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-mango-500 via-gulabi-500 to-jamun-500">
                Things that live on.
              </span>
            </h1>
            <p className="text-base sm:text-lg text-ink-soft max-w-xl leading-relaxed">
              <strong>ShagunSaathi</strong> unites private &amp; public celebration wishlists, guest-list invitations,
              duplicate-gift protection, a pre-owned marketplace, and community-powered delivery.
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
              {CELEBRATION_CATEGORIES.slice(0, 6).map((cat) => (
                <Link
                  key={cat.value}
                  to={`/celebrations?category=${cat.value}`}
                  className="text-xs font-semibold bg-white/90 hover:bg-white border border-cream-200 px-3 py-1 rounded-full text-ink-soft transition"
                >
                  {cat.label}
                </Link>
              ))}
            </div>
          </div>

          {/* Real editorial photo bento collage */}
          <div className="lg:col-span-6 grid grid-cols-12 gap-3">
            <div className="col-span-7 relative rounded-2xl overflow-hidden shadow-warm border border-white/80 h-56 sm:h-64">
              <img
                src="/images/celebration-wedding.jpg"
                alt="Joyful Indian wedding mandap decorated with marigolds and warm fairy lights"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-ink/60 via-transparent to-transparent" />
              <div className="absolute bottom-3 left-3 text-white">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-mango-200">Private &amp; Public</p>
                <p className="font-display font-bold text-sm">Weddings &amp; Family Celebrations</p>
              </div>
            </div>
            <div className="col-span-5 flex flex-col gap-3">
              <div className="relative rounded-2xl overflow-hidden shadow-card border border-white/80 h-[106px] sm:h-[122px]">
                <img
                  src="/images/celebration-diwali.jpg"
                  alt="Diwali terrace decorated with glowing clay and brass diyas and marigold rangoli"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-ink/55 via-transparent to-transparent" />
                <p className="absolute bottom-2 left-2.5 text-white text-xs font-bold">Festivals &amp; Diwali</p>
              </div>
              <div className="relative rounded-2xl overflow-hidden shadow-card border border-white/80 h-[106px] sm:h-[122px]">
                <img
                  src="/images/gift-hero.jpg"
                  alt="Thoughtfully wrapped gift boxes tied with ribbons and flowers"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-ink/55 via-transparent to-transparent" />
                <p className="absolute bottom-2 left-2.5 text-white text-xs font-bold">Thoughtful Gifting</p>
              </div>
            </div>
            <div className="col-span-12 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <Card className="p-3 bg-white/95">
                <p className="text-[10px] font-semibold uppercase text-ink-muted">Public Events</p>
                <p className="text-xl font-display font-extrabold text-mango-600">{stats ? stats.activeCelebrations : '—'}</p>
              </Card>
              <Card className="p-3 bg-white/95">
                <p className="text-[10px] font-semibold uppercase text-ink-muted">Wishes</p>
                <p className="text-xl font-display font-extrabold text-gulabi-500">{stats ? stats.totalWishlistItems : '—'}</p>
              </Card>
              <Card className="p-3 bg-white/95">
                <p className="text-[10px] font-semibold uppercase text-ink-muted">Pre-owned</p>
                <p className="text-xl font-display font-extrabold text-leaf-600">{stats ? stats.preOwnedListings : '—'}</p>
              </Card>
              <Card className="p-3 bg-white/95">
                <p className="text-[10px] font-semibold uppercase text-ink-muted">Shagun (Demo)</p>
                <p className="text-lg font-display font-extrabold text-jamun-600 truncate">
                  {stats ? formatINR(stats.totalSimulatedContributions) : '—'}
                </p>
              </Card>
            </div>
          </div>
        </div>
      </section>

      {/* CELEBRATION PHOTO STRIP */}
      <section>
        <div className="flex items-end justify-between gap-4 mb-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-jamun-500">Every Occasion</p>
            <h2 className="text-2xl sm:text-3xl font-display font-extrabold text-ink">Explore by celebration</h2>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
          {CATEGORY_SHOWCASE.map((item) => (
            <Link key={item.key} to={`/celebrations?category=${item.key}`} className="group block">
              <div className="relative h-40 rounded-2xl overflow-hidden border border-cream-200 shadow-card">
                <img
                  src={item.img}
                  alt={`${item.title} celebration photography`}
                  loading="lazy"
                  className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-ink/75 via-ink/20 to-transparent" />
                <div className="absolute bottom-3 left-3 text-white">
                  <p className="font-display font-bold text-base leading-tight">{item.title}</p>
                  <p className="text-[11px] text-cream-100/90">{item.sub}</p>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* LIFECYCLE */}
      <section>
        <div className="text-center max-w-2xl mx-auto mb-8">
          <p className="text-xs font-bold uppercase tracking-wider text-jamun-500">One Connected Lifecycle</p>
          <h2 className="text-2xl sm:text-3xl font-display font-extrabold text-ink mt-1">
            Private control, zero waste, heartfelt gifting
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

      {/* FEATURED PUBLIC CELEBRATIONS */}
      <section>
        <div className="flex items-end justify-between gap-4 mb-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-mango-600">Community Celebrations</p>
            <h2 className="text-2xl font-display font-extrabold text-ink">Active public wishlists</h2>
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
            <p className="text-xs font-bold uppercase tracking-wider text-leaf-600">Pre-owned &amp; New Treasures</p>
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
          <Card className="p-8 text-center text-sm text-ink-muted">No marketplace listings available yet.</Card>
        )}
      </section>

      {/* BRAND CLOSER */}
      <Card className="p-6 bg-gradient-to-r from-jamun-500 to-jamun-600 text-white border-none flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <HeartHandshake className="h-9 w-9 text-mango-300 shrink-0" />
          <div>
            <p className="font-display font-extrabold text-lg">Har celebration ka apna Saathi!</p>
            <p className="text-xs text-jamun-100">
              Unlisted and Private celebrations stay hidden from public browsing and protect guest contact privacy.
            </p>
          </div>
        </div>
        <Link to="/celebrations/new">
          <Button variant="primary">Create Your Celebration</Button>
        </Link>
      </Card>
    </div>
  );
}
