import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Gift,
  Heart,
  Plus,
  ShoppingBag,
  Sparkles,
  Truck,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/api';
import type {
  Celebration,
  Contribution,
  Delivery,
  MarketplaceListing,
  Reservation,
  TravellerRoute,
} from '../types';
import { formatDate, formatINR } from '../utils/constants';
import { CelebrationCard } from '../components/CelebrationCard';
import { ProductCard } from '../components/ProductCard';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  StatCard,
  StatusPill,
} from '../components/ui';

interface SummaryResponse {
  celebrations: Celebration[];
  reservations: Reservation[];
  contributions: Contribution[];
  listings: MarketplaceListing[];
  routes: TravellerRoute[];
  deliveries: Delivery[];
  unreadNotifications: number;
  earnedFeesSimulated: number;
}

export function DashboardPage() {
  const { user } = useAuth();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['me-summary'],
    queryFn: () => apiRequest<SummaryResponse>('/me/summary'),
  });

  if (isLoading) return <LoadingState label="Loading your celebration hub..." />;
  if (error || !data) {
    return <ErrorState message={error instanceof Error ? error.message : 'Unable to load dashboard.'} onRetry={() => void refetch()} />;
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={`Welcome back, ${user?.name.split(' ')[0] || 'Friend'}`}
        title="Your ShagunSaathi Hub"
        subtitle="Manage your celebrations, reserved gifts, simulated contributions, marketplace items, and shared deliveries."
        actions={
          <>
            <Link to="/celebrations/new">
              <Button icon={<Plus className="h-4 w-4" />}>New Celebration</Button>
            </Link>
            <Link to="/marketplace/new">
              <Button variant="leaf" icon={<ShoppingBag className="h-4 w-4" />}>
                List a Product
              </Button>
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="My Celebrations" value={data.celebrations.length} icon={<Sparkles className="h-5 w-5" />} tone="mango" />
        <StatCard label="Gifts Reserved" value={data.reservations.length} icon={<Gift className="h-5 w-5" />} tone="gulabi" />
        <StatCard label="My Listings" value={data.listings.length} icon={<ShoppingBag className="h-5 w-5" />} tone="leaf" />
        <StatCard
          label="Delivery Fees (Demo)"
          value={formatINR(data.earnedFeesSimulated)}
          sub={`${data.deliveries.length} delivery task(s)`}
          icon={<Truck className="h-5 w-5" />}
          tone="jamun"
        />
      </div>

      {/* My Celebrations */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-display font-bold text-ink">My Celebrations</h2>
          <Link to="/celebrations/new" className="text-xs font-semibold text-jamun-600 hover:underline">
            + Create celebration
          </Link>
        </div>
        {data.celebrations.length === 0 ? (
          <EmptyState
            icon={<Sparkles className="h-6 w-6" />}
            title="No celebrations hosted yet"
            description="Create a wedding, birthday, Diwali, or housewarming wishlist and share it with guests."
            action={<Link to="/celebrations/new"><Button>Create celebration</Button></Link>}
          />
        ) : (
          <div className="grid md:grid-cols-3 gap-5">
            {data.celebrations.map((c) => <CelebrationCard key={c.id} celebration={c} />)}
          </div>
        )}
      </section>

      {/* Reservations & Contributions */}
      <div className="grid lg:grid-cols-2 gap-6">
        <Card className="p-5">
          <h2 className="text-lg font-display font-bold text-ink flex items-center gap-2 mb-4">
            <Gift className="h-5 w-5 text-gulabi-500" /> My Gift Reservations
          </h2>
          {data.reservations.length === 0 ? (
            <p className="text-sm text-ink-muted py-4">You haven&apos;t reserved any gifts yet. Explore public celebrations!</p>
          ) : (
            <div className="space-y-3">
              {data.reservations.slice(0, 6).map((r) => (
                <div key={r.id} className="flex items-center justify-between gap-3 p-3 rounded-xl bg-cream-50 border border-cream-200">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink truncate">{r.itemName}</p>
                    <p className="text-xs text-ink-muted truncate">{r.eventTitle} · {formatDate(r.createdAt)}</p>
                  </div>
                  <StatusPill status={r.status} />
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-display font-bold text-ink flex items-center gap-2">
              <Wallet className="h-5 w-5 text-jamun-500" /> My Contributions
            </h2>
            <Badge tone="mango">Simulated</Badge>
          </div>
          {data.contributions.length === 0 ? (
            <p className="text-sm text-ink-muted py-4">No simulated group contributions made yet.</p>
          ) : (
            <div className="space-y-3">
              {data.contributions.slice(0, 6).map((c) => (
                <div key={c.id} className="flex items-center justify-between gap-3 p-3 rounded-xl bg-cream-50 border border-cream-200">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink truncate">{c.itemName}</p>
                    <p className="text-xs text-ink-muted truncate">{c.eventTitle} · {formatDate(c.createdAt)}</p>
                  </div>
                  <span className="font-display font-bold text-leaf-600 shrink-0">{formatINR(c.amount)}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* My Marketplace Listings */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-display font-bold text-ink">My Marketplace Listings</h2>
          <Link to="/marketplace/new" className="text-xs font-semibold text-jamun-600 hover:underline">
            + List an item
          </Link>
        </div>
        {data.listings.length === 0 ? (
          <EmptyState
            icon={<Heart className="h-6 w-6" />}
            title="Give celebration goods a second life"
            description="List unused gifts or gently used decorations on the ShagunSaathi marketplace."
            action={<Link to="/marketplace/new"><Button variant="leaf">Create listing</Button></Link>}
          />
        ) : (
          <div className="grid md:grid-cols-3 gap-5">
            {data.listings.map((l) => <ProductCard key={l.id} listing={l} compact />)}
          </div>
        )}
      </section>
    </div>
  );
}
