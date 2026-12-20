import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Flag,
  Gift,
  ShoppingBag,
  Sparkles,
  Truck,
  Users,
  Wallet,
} from 'lucide-react';
import { apiRequest } from '../services/api';
import { useToast } from '../context/ToastContext';
import type {
  Celebration,
  Contribution,
  Delivery,
  MarketplaceListing,
  ReportItem,
  User,
} from '../types';
import { formatDate, formatINR } from '../utils/constants';
import {
  Badge,
  Button,
  Card,
  ErrorState,
  LoadingState,
  PageHeader,
  StatCard,
  StatusPill,
} from '../components/ui';

interface AdminOverview {
  stats: {
    totalUsers: number;
    totalCelebrations: number;
    activeCelebrations: number;
    totalWishlistItems: number;
    totalListings: number;
    availableListings: number;
    soldListings: number;
    relistedItems: number;
    reservations: { total: number; active: number; fulfilled: number; cancelled: number; expired: number };
    contributions: { count: number; totalSimulatedAmount: number };
    deliveries: { total: number; requested: number; accepted: number; pickedUp: number; delivered: number; totalSimulatedFees: number };
    openReports: number;
  };
  users: User[];
  celebrations: Celebration[];
  listings: MarketplaceListing[];
  reports: ReportItem[];
  recentDeliveries: Delivery[];
  recentContributions: Contribution[];
}

export function AdminPage() {
  const qc = useQueryClient();
  const toast = useToast();
  const [busyId, setBusyId] = useState<string | null>(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin-overview'],
    queryFn: () => apiRequest<AdminOverview>('/admin/overview'),
  });

  const resolveReport = async (id: string, status: 'resolved' | 'dismissed', archiveTarget = false) => {
    setBusyId(id);
    try {
      await apiRequest(`/admin/reports/${id}/resolve`, {
        method: 'POST',
        body: JSON.stringify({
          status,
          archiveTarget,
          adminNote: archiveTarget ? 'Target archived by admin moderation.' : 'Reviewed by admin.',
        }),
      });
      toast.success(`Report ${status}`);
      await qc.invalidateQueries({ queryKey: ['admin-overview'] });
    } catch (err) {
      toast.error('Moderation failed', err instanceof Error ? err.message : undefined);
    } finally {
      setBusyId(null);
    }
  };

  if (isLoading) return <LoadingState label="Calculating live platform metrics..." />;
  if (error || !data) {
    return <ErrorState message={error instanceof Error ? error.message : 'Admin access required.'} onRetry={() => void refetch()} />;
  }

  const { stats } = data;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Platform Administration"
        title="Admin Control Center"
        subtitle="All metrics below are computed live from persisted records — zero hardcoded statistics."
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Users" value={stats.totalUsers} icon={<Users className="h-5 w-5" />} tone="jamun" />
        <StatCard label="Celebrations" value={stats.totalCelebrations} sub={`${stats.activeCelebrations} active`} icon={<Sparkles className="h-5 w-5" />} tone="mango" />
        <StatCard label="Wishlist Items" value={stats.totalWishlistItems} sub={`${stats.reservations.active} active reservations`} icon={<Gift className="h-5 w-5" />} tone="gulabi" />
        <StatCard label="Marketplace" value={stats.totalListings} sub={`${stats.soldListings} sold · ${stats.relistedItems} relisted`} icon={<ShoppingBag className="h-5 w-5" />} tone="leaf" />
      </div>

      <div className="grid md:grid-cols-3 gap-4">
        <StatCard
          label="Simulated Contributions"
          value={formatINR(stats.contributions.totalSimulatedAmount)}
          sub={`${stats.contributions.count} recorded contributions`}
          icon={<Wallet className="h-5 w-5" />}
          tone="jamun"
        />
        <StatCard
          label="Community Deliveries"
          value={stats.deliveries.total}
          sub={`${stats.deliveries.delivered} delivered · ${formatINR(stats.deliveries.totalSimulatedFees)} fees (demo)`}
          icon={<Truck className="h-5 w-5" />}
          tone="leaf"
        />
        <StatCard
          label="Open Reports"
          value={stats.openReports}
          sub={`${data.reports.length} total reports`}
          icon={<Flag className="h-5 w-5" />}
          tone="gulabi"
        />
      </div>

      {/* Reports Queue */}
      <Card className="p-5 space-y-4">
        <h2 className="font-display font-bold text-lg text-ink">Moderation Queue</h2>
        {data.reports.length === 0 ? (
          <p className="text-sm text-ink-muted">No reports submitted yet. Everything looks harmonious!</p>
        ) : (
          <div className="space-y-3">
            {data.reports.map((r) => (
              <div key={r.id} className="p-4 rounded-xl bg-cream-50 border border-cream-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <StatusPill status={r.status} />
                    <Badge tone="cream">{r.targetType}</Badge>
                    <span className="font-semibold text-sm text-ink">{r.targetTitle}</span>
                  </div>
                  <p className="text-xs text-ink-soft mt-1">Reason: <strong>{r.reason}</strong> {r.details ? `— ${r.details}` : ''}</p>
                  <p className="text-[11px] text-ink-muted">Reported by {r.reporterName} · {formatDate(r.createdAt)}</p>
                </div>
                {r.status === 'open' && (
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" loading={busyId === r.id} onClick={() => void resolveReport(r.id, 'dismissed')}>
                      Dismiss
                    </Button>
                    <Button size="sm" variant="danger" loading={busyId === r.id} onClick={() => void resolveReport(r.id, 'resolved', true)}>
                      Resolve & Archive
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Users & Celebrations tables */}
      <div className="grid lg:grid-cols-2 gap-6">
        <Card className="p-5 overflow-x-auto">
          <h2 className="font-display font-bold text-lg text-ink mb-3">Registered Users</h2>
          <table className="w-full text-left text-xs">
            <thead className="text-ink-muted border-b border-cream-200">
              <tr>
                <th className="py-2 pr-3">Name</th>
                <th className="py-2 pr-3">Email</th>
                <th className="py-2">Roles</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cream-100">
              {data.users.map((u) => (
                <tr key={u.id}>
                  <td className="py-2.5 pr-3 font-semibold text-ink">{u.name}</td>
                  <td className="py-2.5 pr-3 text-ink-muted">{u.email}</td>
                  <td className="py-2.5">{u.roles.join(', ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <Card className="p-5 overflow-x-auto">
          <h2 className="font-display font-bold text-lg text-ink mb-3">Recent Celebrations</h2>
          <table className="w-full text-left text-xs">
            <thead className="text-ink-muted border-b border-cream-200">
              <tr>
                <th className="py-2 pr-3">Title</th>
                <th className="py-2 pr-3">Category</th>
                <th className="py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cream-100">
              {data.celebrations.slice(0, 10).map((c) => (
                <tr key={c.id}>
                  <td className="py-2.5 pr-3 font-semibold text-ink">{c.title}</td>
                  <td className="py-2.5 pr-3 capitalize text-ink-muted">{c.category.replace('_', ' ')}</td>
                  <td className="py-2.5"><StatusPill status={c.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>
    </div>
  );
}
