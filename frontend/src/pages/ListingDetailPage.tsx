import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  CheckCircle2,
  Flag,
  MapPin,
  RefreshCw,
  ShoppingBag,
  Tag,
  Trash2,
  Truck,
} from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { MarketplaceListing } from '../types';
import { CONDITION_LABELS, formatDate, formatINR, productFallbackImage, resolveImageUrl } from '../utils/constants';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  ErrorState,
  Input,
  LoadingState,
  Modal,
  StatusPill,
  Textarea,
} from '../components/ui';

export function ListingDetailPage() {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [busy, setBusy] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reportDetails, setReportDetails] = useState('');
  const [relistOpen, setRelistOpen] = useState(false);
  const [relistPrice, setRelistPrice] = useState('');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['listing', id],
    queryFn: () => apiRequest<{ listing: MarketplaceListing }>(`/marketplace/${id}`),
  });

  const listing = data?.listing;
  const img = listing ? resolveImageUrl(listing.imageUrl) || productFallbackImage(listing.category, listing.title) : undefined;
  const isOwner = Boolean(user && listing && (user.id === listing.sellerId || user.roles.includes('admin')));
  const canRelist = Boolean(
    user &&
      listing &&
      listing.status !== 'available' &&
      (user.id === listing.sellerId || user.id === listing.reservedBy || user.roles.includes('admin')),
  );

  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: ['listing', id] });
    await qc.invalidateQueries({ queryKey: ['marketplace'] });
    await qc.invalidateQueries({ queryKey: ['me-summary'] });
  };

  const act = async (endpoint: string, body?: object, msg?: string) => {
    if (!user) {
      navigate('/login', { state: { from: window.location.pathname } });
      return;
    }
    setBusy(true);
    try {
      await apiRequest(`/marketplace/${id}${endpoint}`, {
        method: 'POST',
        body: body ? JSON.stringify(body) : undefined,
      });
      toast.success(msg || 'Updated!');
      await refresh();
    } catch (err) {
      toast.error('Action failed', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    setBusy(true);
    try {
      await apiRequest(`/marketplace/${id}`, { method: 'DELETE' });
      toast.success('Listing deleted');
      await qc.invalidateQueries({ queryKey: ['marketplace'] });
      navigate('/marketplace');
    } catch (err) {
      toast.error('Delete failed', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
      setDeleteOpen(false);
    }
  };

  const handleReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      navigate('/login');
      return;
    }
    setBusy(true);
    try {
      await apiRequest('/reports', {
        method: 'POST',
        body: JSON.stringify({
          targetType: 'listing',
          targetId: id,
          reason: reportReason,
          details: reportDetails,
        }),
      });
      toast.success('Report submitted', 'An administrator will review this listing.');
      setReportOpen(false);
      setReportReason('');
      setReportDetails('');
    } catch (err) {
      toast.error('Report failed', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  if (isLoading) return <LoadingState label="Loading listing..." />;
  if (error || !listing) {
    return <ErrorState message={error instanceof Error ? error.message : 'Listing not found.'} onRetry={() => void refetch()} />;
  }

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <Link to="/marketplace" className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" /> Back to Marketplace
      </Link>

      <Card className="overflow-hidden grid md:grid-cols-12">
        <div className="md:col-span-6 bg-cream-200 min-h-[280px] flex items-center justify-center overflow-hidden">
          {img && (
            <img
              src={img}
              alt={listing.title}
              onError={(e) => {
                const el = e.currentTarget;
                if (!el.dataset.fallback) {
                  el.dataset.fallback = '1';
                  el.src = '/images/gift-hero.jpg';
                }
              }}
              className="h-full w-full object-cover"
            />
          )}
        </div>

        <div className="md:col-span-6 p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <StatusPill status={listing.status} />
              <Badge tone={listing.condition === 'brand_new' ? 'jamun' : 'leaf'}>{CONDITION_LABELS[listing.condition]}</Badge>
              {listing.relistedCount > 0 && (
                <Badge tone="mango"><RefreshCw className="h-3 w-3" /> Relisted {listing.relistedCount}×</Badge>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-display font-extrabold text-ink">{listing.title}</h1>
            <div className="flex items-baseline gap-2.5">
              <span className="text-3xl font-display font-extrabold text-leaf-600">{formatINR(listing.price)}</span>
              {listing.originalPrice && listing.originalPrice > listing.price && (
                <span className="text-sm text-ink-light line-through">{formatINR(listing.originalPrice)}</span>
              )}
            </div>
            <p className="text-sm text-ink-soft leading-relaxed">{listing.description}</p>
            <div className="text-xs text-ink-muted space-y-1 pt-2 border-t border-cream-200">
              <p className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 text-gulabi-500" /> {listing.location}</p>
              <p>Seller: <strong className="text-ink">{listing.sellerName}</strong> · Posted {formatDate(listing.createdAt)}</p>
              {listing.reservedByName && (
                <p className="text-mango-700 font-medium">Claimed by: {listing.reservedByName}</p>
              )}
            </div>
            {listing.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {listing.tags.map((t) => <Badge key={t} tone="cream">#{t}</Badge>)}
              </div>
            )}
          </div>

          <div className="space-y-2.5">
            {listing.status === 'available' && (
              <div className="flex flex-wrap gap-2">
                <Button loading={busy} icon={<ShoppingBag className="h-4 w-4" />} onClick={() => void act('/reserve', undefined, 'Listing reserved (demo)!')}>
                  Reserve Item
                </Button>
                <Button variant="leaf" loading={busy} icon={<CheckCircle2 className="h-4 w-4" />} onClick={() => void act('/sold', undefined, 'Marked as sold (demo)!')}>
                  Mark Purchased (Demo)
                </Button>
              </div>
            )}
            {listing.status === 'reserved' && (isOwner || listing.reservedBy === user?.id) && (
              <Button variant="leaf" loading={busy} icon={<CheckCircle2 className="h-4 w-4" />} onClick={() => void act('/sold', undefined, 'Transaction marked completed (demo)!')}>
                Complete Sale (Demo)
              </Button>
            )}
            {canRelist && (
              <Button variant="jamun" size="sm" icon={<RefreshCw className="h-4 w-4" />} onClick={() => { setRelistPrice(String(listing.price)); setRelistOpen(true); }}>
                Relist after celebration
              </Button>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-cream-200">
              <Link to={`/delivery?pickup=${encodeURIComponent(listing.location)}&item=${encodeURIComponent(listing.title)}`} className="text-xs font-semibold text-jamun-600 inline-flex items-center gap-1 hover:underline">
                <Truck className="h-3.5 w-3.5" /> Find traveller delivery
              </Link>
              <div className="flex items-center gap-3">
                {user && !isOwner && (
                  <button type="button" onClick={() => setReportOpen(true)} className="text-xs font-medium text-ink-muted hover:text-rose-600 inline-flex items-center gap-1">
                    <Flag className="h-3 w-3" /> Report
                  </button>
                )}
                {isOwner && (
                  <button type="button" onClick={() => setDeleteOpen(true)} className="text-xs font-medium text-rose-600 hover:underline inline-flex items-center gap-1">
                    <Trash2 className="h-3 w-3" /> Delete
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </Card>

      <Modal open={relistOpen} onClose={() => setRelistOpen(false)} title="Relist item for a new celebration">
        <div className="space-y-4">
          <p className="text-sm text-ink-soft">Put this item back on the marketplace so it lives on at another celebration.</p>
          <Input label="New price (₹)" type="number" min={0} value={relistPrice} onChange={(e) => setRelistPrice(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRelistOpen(false)}>Cancel</Button>
            <Button
              variant="jamun"
              loading={busy}
              onClick={async () => {
                await act('/relist', { price: Number(relistPrice) || listing.price }, 'Item relisted and available again!');
                setRelistOpen(false);
              }}
            >
              Confirm Relist
            </Button>
          </div>
        </div>
      </Modal>

      <Modal open={reportOpen} onClose={() => setReportOpen(false)} title="Report listing">
        <form onSubmit={handleReport} className="space-y-4">
          <Input label="Reason" required placeholder="e.g. Misleading condition, spam" value={reportReason} onChange={(e) => setReportReason(e.target.value)} />
          <Textarea label="Additional details" value={reportDetails} onChange={(e) => setReportDetails(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setReportOpen(false)}>Cancel</Button>
            <Button type="submit" variant="danger" loading={busy}>Submit report</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteOpen}
        title="Delete this listing?"
        message="This removes the listing permanently from the marketplace."
        confirmLabel="Delete"
        loading={busy}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteOpen(false)}
      />
    </div>
  );
}
