import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Archive,
  Ban,
  CalendarDays,
  CheckCircle2,
  Copy,
  EyeOff,
  Gift,
  Globe2,
  Lock,
  MapPin,
  Plus,
  Recycle,
  Share2,
  ShoppingBag,
  Sparkles,
  Trash2,
  Undo2,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type {
  Celebration,
  FulfilmentMode,
  ItemPriority,
  MarketplaceListing,
  WishlistItem,
} from '../types';
import {
  categoryMeta,
  celebrationFallbackImage,
  CONDITION_LABELS,
  CONTRIBUTION_ACCESS_META,
  formatDate,
  formatINR,
  FULFILMENT_LABELS,
  getGuestAccessToken,
  ITEM_CATEGORIES,
  resolveImageUrl,
  VISIBILITY_META,
} from '../utils/constants';
import { GuestAccessGate } from '../components/celebration/GuestAccessGate';
import {
  HostAccessRequestsPanel,
  HostGuestListPanel,
  HostShareAndPrivacyPanel,
} from '../components/celebration/HostGuestStudio';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
  Modal,
  ProgressBar,
  Select,
  StatusPill,
  Textarea,
} from '../components/ui';

type StudioTab = 'wishlist' | 'guests' | 'requests' | 'contributions' | 'privacy';

export function CelebrationDetailPage() {
  const { idOrSlug = '' } = useParams();
  const [searchParams] = useSearchParams();
  const inviteToken = searchParams.get('invite') || undefined;
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [activeTab, setActiveTab] = useState<StudioTab>('wishlist');
  const [verifyModalOpen, setVerifyModalOpen] = useState(false);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [matchItem, setMatchItem] = useState<WishlistItem | null>(null);
  const [contribItem, setContribItem] = useState<WishlistItem | null>(null);
  const [reserveItem, setReserveItem] = useState<WishlistItem | null>(null);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [deleteItemTarget, setDeleteItemTarget] = useState<WishlistItem | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [guestTokenVersion, setGuestTokenVersion] = useState(0);

  const [newItem, setNewItem] = useState({
    name: '',
    description: '',
    category: 'Home & Decor',
    priority: 'medium' as ItemPriority,
    quantity: 1,
    targetAmount: '',
    fulfilmentMode: 'either' as FulfilmentMode,
  });

  const [contribAmount, setContribAmount] = useState('');
  const [contribMsg, setContribMsg] = useState('');
  const [contribKey, setContribKey] = useState(() => `idem_${Date.now()}`);
  const [reserveNote, setReserveNote] = useState('');

  // First try resolving guest token by matching idOrSlug or cached celebration ID
  const cachedEventId = qc.getQueryData<{ celebration: Celebration }>(['celebration', idOrSlug, inviteToken, guestTokenVersion])?.celebration?.id;
  const activeGuestHeaders = (eventId?: string): Record<string, string> => {
    const idToCheck = eventId || cachedEventId || idOrSlug;
    let tok = getGuestAccessToken(idToCheck);
    if (!tok) {
      // Fallback scan for any saved celebration guest token matching this id/slug
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.startsWith('shagunsaathi_guest_') && eventId && k === `shagunsaathi_guest_${eventId}`) {
            tok = localStorage.getItem(k);
          }
        }
      } catch {
        // ignore
      }
    }
    return tok ? { 'X-Guest-Access-Token': tok } : {};
  };

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['celebration', idOrSlug, inviteToken, guestTokenVersion, user?.id],
    queryFn: async () => {
      const qs = inviteToken ? `?invite=${encodeURIComponent(inviteToken)}` : '';
      // If we previously stored a guest token keyed by event ID, include it
      const headers: Record<string, string> = {};
      try {
        const storedId = localStorage.getItem(`shagunsaathi_slug_${idOrSlug}`);
        const tok = (storedId && getGuestAccessToken(storedId)) || getGuestAccessToken(idOrSlug);
        if (tok) headers['X-Guest-Access-Token'] = tok;
      } catch {
        // ignore
      }
      const res = await apiRequest<{ celebration: Celebration }>(`/celebrations/${idOrSlug}${qs}`, { headers });
      try {
        localStorage.setItem(`shagunsaathi_slug_${idOrSlug}`, res.celebration.id);
      } catch {
        // ignore
      }
      return res;
    },
  });

  const celebration = data?.celebration;
  const isHost = Boolean(user && celebration && (user.id === celebration.hostId || user.roles.includes('admin')));

  const { data: matchData, isLoading: matchLoading } = useQuery({
    queryKey: ['item-matches', celebration?.id, matchItem?.id],
    queryFn: () =>
      apiRequest<{ matches: MarketplaceListing[] }>(
        `/celebrations/${celebration!.id}/items/${matchItem!.id}/matches`,
      ),
    enabled: Boolean(celebration && matchItem),
  });

  const refreshAll = async () => {
    setGuestTokenVersion((v) => v + 1);
    await qc.invalidateQueries({ queryKey: ['celebration', idOrSlug] });
    await qc.invalidateQueries({ queryKey: ['celebrations'] });
    await qc.invalidateQueries({ queryKey: ['marketplace'] });
    await qc.invalidateQueries({ queryKey: ['me-summary'] });
  };

  const copyShareLink = async () => {
    if (!celebration) return;
    const url = `${window.location.origin}/celebrations/${celebration.slug}${
      celebration.invitationToken ? `?invite=${celebration.invitationToken}` : ''
    }`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Share link copied!', url);
    } catch {
      toast.info('Share link', url);
    }
  };

  const requireParticipationAccess = (): boolean => {
    if (!celebration) return false;
    if (celebration.contributionAccess === 'disabled') {
      toast.info('Contributions disabled', 'The host has paused reservations & contributions for this celebration.');
      return false;
    }
    if (celebration.canContribute) return true;
    if (celebration.contributionAccess === 'invited_only') {
      setVerifyModalOpen(true);
      return false;
    }
    if (!user) {
      toast.info('Please sign in first', 'Sign in or verify your invitation to participate.');
      navigate('/login', { state: { from: window.location.pathname } });
      return false;
    }
    return true;
  };

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!celebration) return;
    setBusyId('add-item');
    try {
      await apiRequest(`/celebrations/${celebration.id}/items`, {
        method: 'POST',
        body: JSON.stringify({
          ...newItem,
          quantity: Number(newItem.quantity) || 1,
          targetAmount: newItem.targetAmount ? Number(newItem.targetAmount) : undefined,
        }),
      });
      toast.success('Wishlist item added!');
      setAddModalOpen(false);
      setNewItem({ name: '', description: '', category: 'Home & Decor', priority: 'medium', quantity: 1, targetAmount: '', fulfilmentMode: 'either' });
      await refreshAll();
    } catch (err) {
      toast.error('Could not add item', err instanceof Error ? err.message : undefined);
    } finally {
      setBusyId(null);
    }
  };

  const handleReserve = async (item: WishlistItem, linkedListingId?: string, note?: string) => {
    if (!celebration) return;
    if (!requireParticipationAccess()) return;
    setBusyId(linkedListingId || item.id);
    try {
      await apiRequest(`/celebrations/${celebration.id}/items/${item.id}/reserve`, {
        method: 'POST',
        headers: activeGuestHeaders(celebration.id),
        body: JSON.stringify({ linkedListingId, note }),
      });
      toast.success(
        linkedListingId ? 'Wish fulfilled via marketplace!' : 'Gift reserved for you!',
        linkedListingId
          ? 'Both the wishlist item and listing are now atomically marked claimed.'
          : 'No other guest can reserve this item while held by you.',
      );
      setReserveItem(null);
      setReserveNote('');
      setMatchItem(null);
      await refreshAll();
    } catch (err) {
      toast.error('Reservation prevented', err instanceof Error ? err.message : undefined);
      await refreshAll();
    } finally {
      setBusyId(null);
    }
  };

  const handleRelease = async (item: WishlistItem) => {
    if (!celebration || !item.activeReservationId) return;
    setBusyId(item.id);
    try {
      await apiRequest(
        `/celebrations/${celebration.id}/items/${item.id}/reservations/${item.activeReservationId}/release`,
        { method: 'POST' },
      );
      toast.success('Reservation released', `"${item.name}" is available again.`);
      await refreshAll();
    } catch (err) {
      toast.error('Could not release', err instanceof Error ? err.message : undefined);
    } finally {
      setBusyId(null);
    }
  };

  const handleContribute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!celebration || !contribItem) return;
    if (!requireParticipationAccess()) return;
    setBusyId(contribItem.id);
    try {
      const res = await apiRequest<{ duplicate: boolean }>(
        `/celebrations/${celebration.id}/items/${contribItem.id}/contributions`,
        {
          method: 'POST',
          headers: { 'Idempotency-Key': contribKey, ...activeGuestHeaders(celebration.id) },
          body: JSON.stringify({ amount: Number(contribAmount), message: contribMsg, idempotencyKey: contribKey }),
        },
      );
      toast.success(
        res.duplicate ? 'Duplicate prevented (idempotent)' : 'Simulated contribution recorded!',
        `₹${Number(contribAmount).toLocaleString('en-IN')} toward ${contribItem.name}.`,
      );
      setContribItem(null);
      setContribAmount('');
      setContribMsg('');
      setContribKey(`idem_${Date.now()}`);
      await refreshAll();
    } catch (err) {
      toast.error('Contribution failed', err instanceof Error ? err.message : undefined);
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteItem = async () => {
    if (!celebration || !deleteItemTarget) return;
    setBusyId(deleteItemTarget.id);
    try {
      await apiRequest(`/celebrations/${celebration.id}/items/${deleteItemTarget.id}`, { method: 'DELETE' });
      toast.success('Wishlist item removed');
      setDeleteItemTarget(null);
      await refreshAll();
    } catch (err) {
      toast.error('Delete failed', err instanceof Error ? err.message : undefined);
    } finally {
      setBusyId(null);
    }
  };

  const handleArchive = async () => {
    if (!celebration) return;
    setBusyId('archive');
    try {
      await apiRequest(`/celebrations/${celebration.id}`, { method: 'DELETE' });
      toast.success('Celebration archived');
      setArchiveOpen(false);
      await refreshAll();
      navigate('/dashboard');
    } catch (err) {
      toast.error('Archive failed', err instanceof Error ? err.message : undefined);
    } finally {
      setBusyId(null);
    }
  };

  if (isLoading) return <LoadingState label="Loading celebration..." />;
  if (error || !celebration) {
    return <ErrorState message={error instanceof Error ? error.message : 'Celebration not found.'} onRetry={() => void refetch()} />;
  }

  // Private Celebration Gate — NO wishlist, contributions, or guest list exposed!
  if (celebration.accessGranted === false) {
    return (
      <GuestAccessGate
        celebration={celebration}
        inviteToken={inviteToken}
        mode="full_gate"
        onVerified={() => void refreshAll()}
      />
    );
  }

  const meta = categoryMeta(celebration.category);
  const vis = VISIBILITY_META[celebration.visibility] || VISIBILITY_META.public;
  const VisIcon = celebration.visibility === 'private' ? Lock : celebration.visibility === 'unlisted' ? EyeOff : Globe2;
  const cover = resolveImageUrl(celebration.coverImageUrl) || celebrationFallbackImage(celebration.category);
  const items = celebration.items || [];
  const summary = celebration.summary!;
  const contributions = celebration.contributions || [];
  const gm = celebration.guestMetrics;
  const accessMeta = CONTRIBUTION_ACCESS_META[celebration.contributionAccess || 'open'];

  return (
    <div className="space-y-6">
      {/* Real Photographic Banner */}
      <div className="relative overflow-hidden rounded-3xl border border-cream-200 shadow-warm bg-ink min-h-[240px] flex items-end">
        <img src={cover} alt={celebration.title} className="absolute inset-0 w-full h-full object-cover opacity-80" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink/90 via-ink/45 to-ink/15" />
        <div className="relative w-full p-6 sm:p-9 flex flex-col lg:flex-row lg:items-end justify-between gap-6 text-white">
          <div className="space-y-2.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="cream" className="bg-white/95 border-white">{meta.label}</Badge>
              <Badge tone={vis.tone} className="bg-white/95">
                <VisIcon className="h-3 w-3" /> {vis.label}
              </Badge>
              <Badge tone="cream" className="bg-white/90 text-ink">
                {celebration.contributionAccess === 'disabled' ? <Ban className="h-3 w-3" /> : <UserCheck className="h-3 w-3" />}
                {accessMeta.label}
              </Badge>
              {celebration.isDemo && <Badge tone="ink">Demo Seed</Badge>}
            </div>
            <h1 className="text-3xl sm:text-4xl font-display font-extrabold leading-tight">{celebration.title}</h1>
            <p className="text-sm text-cream-100/95 leading-relaxed">{celebration.description}</p>
            <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs sm:text-sm text-cream-100 font-medium pt-1">
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays className="h-4 w-4 text-mango-300" />
                {formatDate(celebration.eventDate)} {celebration.eventTime ? `· ${celebration.eventTime}` : ''}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-gulabi-300" />
                {celebration.venue}, {celebration.city}
              </span>
              <span className="text-mango-200">Hosted by {celebration.hostName}</span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" icon={<Copy className="h-4 w-4" />} onClick={() => void copyShareLink()}>
              Copy link
            </Button>
            {isHost ? (
              <>
                <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setAddModalOpen(true)}>Add Wish</Button>
                <Button variant="outline" size="sm" icon={<Recycle className="h-4 w-4" />} onClick={() => navigate(`/marketplace/new?sourceEventId=${celebration.id}`)}>
                  Post-event Relist
                </Button>
                <Button variant="ghost" size="sm" className="!text-white hover:!bg-white/15" icon={<Archive className="h-4 w-4" />} onClick={() => setArchiveOpen(true)}>
                  Archive
                </Button>
              </>
            ) : celebration.contributionAccess === 'invited_only' && !celebration.guestSession ? (
              <Button size="sm" variant="jamun" icon={<UserCheck className="h-4 w-4" />} onClick={() => setVerifyModalOpen(true)}>
                Verify Invitation
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      {/* Guest verification status banner */}
      {celebration.guestSession && !isHost && (
        <div className="rounded-2xl bg-leaf-50 border border-leaf-200 px-4 py-3 text-xs text-leaf-700 font-medium flex items-center justify-between gap-2">
          <span>
            Welcome, <strong>{celebration.guestSession.fullName}</strong>! Your invitation is verified (local demo check).
            {celebration.canContribute ? ' You can reserve gifts and make simulated contributions.' : ' Contributions are currently view-only.'}
          </span>
        </div>
      )}

      {celebration.contributionAccess === 'disabled' && (
        <div className="rounded-2xl bg-cream-200 border border-cream-300 px-4 py-3 text-xs text-ink-soft font-medium flex items-center gap-2">
          <Ban className="h-4 w-4 text-ink-muted shrink-0" />
          <span>Contributions and gift reservations are currently disabled by the host (view-only mode).</span>
        </div>
      )}

      {/* Summary KPI strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
        <Card className="p-4">
          <p className="text-xs text-ink-muted font-medium">Wishlist Ready</p>
          <p className="text-2xl font-display font-extrabold text-leaf-600 mt-0.5">{summary.completionPercent}%</p>
          <ProgressBar value={summary.completionPercent} color="leaf" className="mt-2" />
        </Card>
        <Card className="p-4">
          <p className="text-xs text-ink-muted font-medium">Available Wishes</p>
          <p className="text-2xl font-display font-extrabold text-ink mt-0.5">{summary.availableItems}</p>
          <p className="text-xs text-ink-muted">of {summary.totalItems} total · {summary.fulfilledItems} fulfilled</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-ink-muted font-medium">Group Goals (Demo)</p>
          <p className="text-xl font-display font-extrabold text-mango-600 mt-0.5">{formatINR(summary.contributedTotal)}</p>
          <p className="text-xs text-ink-muted">of {formatINR(summary.goalTotal)} goal</p>
        </Card>
        {gm ? (
          <Card className="p-4">
            <p className="text-xs text-ink-muted font-medium">Guest List (Private)</p>
            <p className="text-2xl font-display font-extrabold text-jamun-600 mt-0.5">{gm.totalInvited}</p>
            <p className="text-xs text-ink-muted">{gm.accessedCount} accessed · {gm.pendingAccessRequests} pending req</p>
          </Card>
        ) : (
          <Card className="p-4">
            <p className="text-xs text-ink-muted font-medium">Reserved Gifts</p>
            <p className="text-2xl font-display font-extrabold text-jamun-600 mt-0.5">{summary.reservedItems + summary.fulfilledItems}</p>
            <p className="text-xs text-ink-muted">Duplicate-free locked</p>
          </Card>
        )}
      </div>

      {/* Host Studio Tab Navigation */}
      {isHost && (
        <div className="flex gap-2 overflow-x-auto pb-1 border-b border-cream-200 scrollbar-thin">
          {(
            [
              { id: 'wishlist', label: `Wishlist (${items.length})`, icon: Gift },
              { id: 'guests', label: `Guest List (${gm?.totalInvited ?? 0})`, icon: Users },
              { id: 'requests', label: `Access Requests (${gm?.pendingAccessRequests ?? 0})`, icon: UserCheck },
              { id: 'contributions', label: `Contributions (${contributions.length})`, icon: Wallet },
              { id: 'privacy', label: 'Share & Privacy', icon: Lock },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition ${
                activeTab === id ? 'bg-jamun-500 text-white' : 'bg-white text-ink-soft hover:bg-cream-200'
              }`}
            >
              <Icon className="h-4 w-4" /> {label}
            </button>
          ))}
        </div>
      )}

      {/* GUEST LIST TAB */}
      {isHost && activeTab === 'guests' && (
        <HostGuestListPanel celebration={celebration} onChanged={() => void refreshAll()} />
      )}

      {/* ACCESS REQUESTS TAB */}
      {isHost && activeTab === 'requests' && (
        <HostAccessRequestsPanel celebration={celebration} onChanged={() => void refreshAll()} />
      )}

      {/* SHARE & PRIVACY TAB */}
      {isHost && activeTab === 'privacy' && (
        <HostShareAndPrivacyPanel celebration={celebration} onChanged={() => void refreshAll()} />
      )}

      {/* WISHLIST TAB (Always visible for guests, default tab for hosts) */}
      {(!isHost || activeTab === 'wishlist') && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-display font-extrabold text-ink">Collaborative Wishlist</h2>
              <p className="text-xs text-ink-muted">Atomic reservations prevent duplicate gifts. Pre-owned matches connect directly with our marketplace.</p>
            </div>
            {isHost && (
              <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setAddModalOpen(true)}>Add item</Button>
            )}
          </div>

          {items.length === 0 ? (
            <EmptyState
              icon={<Gift className="h-6 w-6" />}
              title="Wishlist is empty"
              description={isHost ? 'Add gifts or group goals so guests know what would make your celebration meaningful!' : 'Check back soon once the host adds wishes.'}
              action={isHost ? <Button onClick={() => setAddModalOpen(true)}>Add first wish</Button> : undefined}
            />
          ) : (
            <div className="grid md:grid-cols-2 gap-4">
              {items.map((item) => {
                const isContrib = item.fulfilmentMode === 'contribution';
                const target = item.targetAmount || 0;
                const remaining = Math.max(0, target - (item.contributedAmount || 0));
                const canRelease = Boolean(
                  user && item.status === 'reserved' && item.activeReservationId && (item.reservedBy === user.id || isHost),
                );
                const disabledMode = celebration.contributionAccess === 'disabled';

                return (
                  <Card key={item.id} className="p-5 flex flex-col justify-between gap-4">
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5 mb-1">
                            <Badge tone={isContrib ? 'jamun' : item.fulfilmentMode === 'pre_owned' ? 'leaf' : 'cream'}>
                              {FULFILMENT_LABELS[item.fulfilmentMode]}
                            </Badge>
                            <Badge tone={item.priority === 'essential' ? 'rose' : item.priority === 'high' ? 'mango' : 'cream'}>
                              {item.priority.replace('_', ' ')}
                            </Badge>
                          </div>
                          <h3 className="font-display font-bold text-lg text-ink">{item.name}</h3>
                        </div>
                        <StatusPill status={item.status} />
                      </div>

                      {item.description && <p className="text-sm text-ink-soft">{item.description}</p>}

                      <div className="flex flex-wrap gap-3 text-xs text-ink-muted">
                        <span>Category: <strong className="text-ink">{item.category}</strong></span>
                        <span>Qty: <strong className="text-ink">{item.quantity}</strong></span>
                        {item.targetAmount && <span>Target: <strong className="text-ink">{formatINR(item.targetAmount)}</strong></span>}
                      </div>

                      {isContrib && target > 0 && (
                        <div className="p-3 rounded-xl bg-jamun-50 border border-jamun-200 space-y-1.5">
                          <div className="flex justify-between text-xs font-semibold">
                            <span className="text-jamun-700">{formatINR(item.contributedAmount)} raised ({Math.round((item.contributedAmount / target) * 100)}%)</span>
                            <span className="text-ink-muted">{formatINR(remaining)} left</span>
                          </div>
                          <ProgressBar value={item.contributedAmount} max={target} color="jamun" />
                          <p className="text-[11px] text-ink-muted">Simulated demo contributions · No real money</p>
                        </div>
                      )}

                      {item.reservedByName && (
                        <div className="flex items-center gap-1.5 text-xs font-medium text-mango-700 bg-mango-50 border border-mango-200 px-3 py-1.5 rounded-xl">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                          <span>{item.status === 'fulfilled' ? 'Fulfilled' : 'Reserved'} by <strong>{item.reservedByName}</strong></span>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-cream-200">
                      {isContrib ? (
                        <Button
                          size="sm"
                          variant="jamun"
                          disabled={remaining <= 0 || disabledMode}
                          icon={<Wallet className="h-4 w-4" />}
                          onClick={() => {
                            if (!requireParticipationAccess()) return;
                            setContribItem(item);
                            setContribAmount(remaining > 0 ? String(Math.min(1000, remaining)) : '');
                            setContribKey(`idem_${Date.now()}_${item.id}`);
                          }}
                        >
                          {remaining <= 0 ? 'Goal Reached!' : disabledMode ? 'Disabled' : 'Contribute (Demo)'}
                        </Button>
                      ) : (
                        <>
                          {item.status === 'available' && (
                            <>
                              <Button
                                size="sm"
                                disabled={disabledMode}
                                icon={<Gift className="h-4 w-4" />}
                                onClick={() => {
                                  if (!requireParticipationAccess()) return;
                                  setReserveItem(item);
                                }}
                              >
                                {disabledMode ? 'Disabled' : 'Reserve Gift'}
                              </Button>
                              <Button
                                size="sm"
                                variant="leaf"
                                disabled={disabledMode}
                                icon={<ShoppingBag className="h-4 w-4" />}
                                onClick={() => setMatchItem(item)}
                              >
                                Find Matches
                              </Button>
                            </>
                          )}
                          {canRelease && (
                            <Button size="sm" variant="outline" loading={busyId === item.id} icon={<Undo2 className="h-4 w-4" />} onClick={() => void handleRelease(item)}>
                              Release
                            </Button>
                          )}
                        </>
                      )}

                      {isHost && (
                        <button
                          type="button"
                          onClick={() => setDeleteItemTarget(item)}
                          className="ml-auto p-1.5 rounded-lg text-ink-light hover:text-rose-600 hover:bg-rose-50 transition"
                          title="Delete item"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* CONTRIBUTIONS FEED */}
      {(!isHost || activeTab === 'contributions' || activeTab === 'wishlist') && contributions.length > 0 && (
        <section>
          <div className="flex items-center gap-2 mb-3">
            <h2 className="text-xl font-display font-bold text-ink">Group Shagun Feed</h2>
            <Badge tone="mango">Simulated</Badge>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {contributions.map((c) => (
              <Card key={c.id} className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-sm text-ink">{c.contributorName}</p>
                    <p className="text-xs text-ink-muted">{c.itemName}</p>
                  </div>
                  <span className="font-display font-bold text-leaf-600">{formatINR(c.amount)}</span>
                </div>
                {c.message && <p className="text-xs text-ink-soft italic mt-2">&ldquo;{c.message}&rdquo;</p>}
              </Card>
            ))}
          </div>
        </section>
      )}

      <Card className="p-4 bg-cream-50 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm text-ink-soft">
          <Share2 className="h-4 w-4 text-jamun-500" />
          <span>Share link: <code className="bg-white px-2 py-0.5 rounded border border-cream-200 text-xs">/celebrations/{celebration.slug}</code></span>
        </div>
        <Button size="sm" variant="outline" onClick={() => void copyShareLink()}>Copy share link</Button>
      </Card>

      {/* Verify Invitation Modal (for Unlisted/Public with invited_only contribution mode) */}
      <Modal
        open={verifyModalOpen}
        onClose={() => setVerifyModalOpen(false)}
        title={`Verify Invitation for ${celebration.title}`}
        subtitle="Only approved invited guests can reserve gifts or contribute."
      >
        <GuestAccessGate
          celebration={celebration}
          inviteToken={inviteToken}
          mode="contribute_gate"
          onVerified={() => {
            setVerifyModalOpen(false);
            void refreshAll();
          }}
          onCancel={() => setVerifyModalOpen(false)}
        />
      </Modal>

      {/* Add Wishlist Item Modal */}
      <Modal open={addModalOpen} onClose={() => setAddModalOpen(false)} title="Add Wishlist Item" subtitle="Guests can reserve it atomically or fulfil it via the marketplace.">
        <form onSubmit={handleAddItem} className="space-y-4">
          <Input label="Item name" required placeholder="e.g. Brass Diya Set" value={newItem.name} onChange={(e) => setNewItem({ ...newItem, name: e.target.value })} />
          <Textarea label="Description / note" placeholder="Any size, colour, or eco-friendly preferences..." value={newItem.description} onChange={(e) => setNewItem({ ...newItem, description: e.target.value })} />
          <div className="grid sm:grid-cols-2 gap-3">
            <Select label="Category" value={newItem.category} onChange={(e) => setNewItem({ ...newItem, category: e.target.value })}>
              {ITEM_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </Select>
            <Select label="Fulfilment mode" value={newItem.fulfilmentMode} onChange={(e) => setNewItem({ ...newItem, fulfilmentMode: e.target.value as FulfilmentMode })}>
              <option value="either">New or Pre-owned</option>
              <option value="pre_owned">Pre-owned Preferred</option>
              <option value="new">New Only</option>
              <option value="contribution">Group Contribution Goal</option>
            </Select>
          </div>
          <div className="grid sm:grid-cols-3 gap-3">
            <Select label="Priority" value={newItem.priority} onChange={(e) => setNewItem({ ...newItem, priority: e.target.value as ItemPriority })}>
              <option value="essential">Essential</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="nice_to_have">Nice to have</option>
            </Select>
            <Input label="Quantity" type="number" min={1} max={50} value={newItem.quantity} onChange={(e) => setNewItem({ ...newItem, quantity: Number(e.target.value) })} />
            <Input label={newItem.fulfilmentMode === 'contribution' ? 'Goal target (₹)*' : 'Est. budget (₹)'} type="number" required={newItem.fulfilmentMode === 'contribution'} placeholder="2500" value={newItem.targetAmount} onChange={(e) => setNewItem({ ...newItem, targetAmount: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setAddModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={busyId === 'add-item'}>Add to Wishlist</Button>
          </div>
        </form>
      </Modal>

      {/* Reserve Confirmation Modal */}
      <Modal open={Boolean(reserveItem)} onClose={() => setReserveItem(null)} title={`Reserve "${reserveItem?.name || ''}"`} subtitle="Atomic lock guarantees no other guest can reserve this exact gift.">
        <div className="space-y-4">
          <Textarea label="Optional note to host" placeholder="e.g. Bringing it wrapped in recycled kraft paper!" value={reserveNote} onChange={(e) => setReserveNote(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setReserveItem(null)}>Cancel</Button>
            <Button loading={busyId === reserveItem?.id} onClick={() => reserveItem && void handleReserve(reserveItem, undefined, reserveNote)}>Confirm Reservation</Button>
          </div>
        </div>
      </Modal>

      {/* Contribute Modal */}
      <Modal open={Boolean(contribItem)} onClose={() => setContribItem(null)} title={`Contribute to "${contribItem?.name || ''}"`} subtitle="Simulated demo contribution — NO real payment gateway or UPI charge.">
        <form onSubmit={handleContribute} className="space-y-4">
          <div className="rounded-xl bg-mango-50 border border-mango-200 px-3.5 py-2.5 text-xs text-mango-700 font-medium">
            Demo Simulation Only: Submitting records a virtual contribution with idempotency protection.
          </div>
          <Input label="Amount (₹)" type="number" min={1} required value={contribAmount} onChange={(e) => setContribAmount(e.target.value)} hint={contribItem?.targetAmount ? `Remaining goal: ${formatINR(Math.max(0, contribItem.targetAmount - contribItem.contributedAmount))}` : undefined} />
          <Textarea label="Blessing / message (optional)" placeholder="Warm wishes for the celebration!" value={contribMsg} onChange={(e) => setContribMsg(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setContribItem(null)}>Cancel</Button>
            <Button type="submit" variant="jamun" loading={busyId === contribItem?.id}>Confirm Simulated Gift</Button>
          </div>
        </form>
      </Modal>

      {/* Marketplace Matches Modal */}
      <Modal open={Boolean(matchItem)} onClose={() => setMatchItem(null)} title={`Marketplace Matches for "${matchItem?.name || ''}"`} subtitle="Reserve & fulfil this wish directly with a matching pre-owned or new listing." maxWidth="max-w-2xl">
        {matchLoading ? (
          <LoadingState label="Searching matching listings..." />
        ) : (matchData?.matches || []).length === 0 ? (
          <div className="text-center py-6 space-y-3">
            <p className="text-sm text-ink-muted">No matching marketplace listings found right now.</p>
            <Link to="/marketplace"><Button variant="outline" size="sm">Browse all marketplace items</Button></Link>
          </div>
        ) : (
          <div className="space-y-3">
            {(matchData?.matches || []).map((l) => (
              <div key={l.id} className="p-4 rounded-2xl border border-cream-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone="jamun"><Sparkles className="h-3 w-3" /> {l.matchScore}% match</Badge>
                    <Badge tone="leaf">{CONDITION_LABELS[l.condition]}</Badge>
                  </div>
                  <p className="font-display font-bold text-ink">{l.title}</p>
                  <p className="text-xs text-ink-muted">{formatINR(l.price)} · {l.location} · Seller: {l.sellerName}</p>
                  {l.matchReasons && <p className="text-[11px] text-leaf-700">{l.matchReasons.join(' · ')}</p>}
                </div>
                <Button size="sm" variant="leaf" loading={busyId === l.id} onClick={() => matchItem && void handleReserve(matchItem, l.id)}>Fulfil with this</Button>
              </div>
            ))}
          </div>
        )}
      </Modal>

      <ConfirmDialog open={archiveOpen} title="Archive this celebration?" message="Archived celebrations are hidden from public browsing but remain safely stored in your dashboard." confirmLabel="Archive" loading={busyId === 'archive'} onConfirm={() => void handleArchive()} onCancel={() => setArchiveOpen(false)} />
      <ConfirmDialog open={Boolean(deleteItemTarget)} title="Remove wishlist item?" message={`Are you sure you want to delete "${deleteItemTarget?.name || ''}" from the wishlist?`} confirmLabel="Delete item" loading={busyId === deleteItemTarget?.id} onConfirm={() => void handleDeleteItem()} onCancel={() => setDeleteItemTarget(null)} />
    </div>
  );
}
