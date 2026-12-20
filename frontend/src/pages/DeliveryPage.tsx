import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  KeyRound,
  Package,
  Plus,
  Route,
  Sparkles,
  Truck,
} from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { Delivery, PackageSize, RouteMatchResult, TravellerRoute } from '../types';
import { formatDate, formatINR } from '../utils/constants';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  PageHeader,
  Select,
  StatusPill,
  Textarea,
} from '../components/ui';

export function DeliveryPage() {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [params] = useSearchParams();

  const [tab, setTab] = useState<'match' | 'routes' | 'deliveries'>('match');
  const [routeModalOpen, setRouteModalOpen] = useState(false);
  const [otpModal, setOtpModal] = useState<{ delivery: Delivery; stage: 'pickup' | 'complete' } | null>(null);
  const [otpInput, setOtpInput] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  // Match finder state
  const [queryForm, setQueryForm] = useState({
    pickupLocation: params.get('pickup') || 'Mumbai',
    destination: 'Pune',
    preferredDate: new Date(Date.now() + 3 * 24 * 3600 * 1000).toISOString().slice(0, 10),
    packageSize: 'medium' as PackageSize,
    deliveryFee: '280',
    itemDetails: params.get('item') || 'Celebration gift box',
  });
  const [matchResults, setMatchResults] = useState<RouteMatchResult[] | null>(null);
  const [searching, setSearching] = useState(false);

  // New traveller route form
  const [newRoute, setNewRoute] = useState({
    origin: 'Mumbai',
    destination: 'Pune',
    stops: 'Lonavala',
    travelDate: new Date(Date.now() + 3 * 24 * 3600 * 1000).toISOString().slice(0, 10),
    availableCapacity: 'medium' as PackageSize,
    maxWeightKg: '8',
    deliveryFee: '250',
    notes: '',
  });

  const { data: routesData } = useQuery({
    queryKey: ['delivery-routes'],
    queryFn: () => apiRequest<{ routes: TravellerRoute[] }>('/delivery/routes?status=active'),
  });

  const { data: deliveriesData } = useQuery({
    queryKey: ['delivery-requests'],
    queryFn: () => apiRequest<{ deliveries: Delivery[] }>('/delivery/requests'),
  });

  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: ['delivery-routes'] });
    await qc.invalidateQueries({ queryKey: ['delivery-requests'] });
    await qc.invalidateQueries({ queryKey: ['me-summary'] });
  };

  const handleFindMatches = async (e: React.FormEvent) => {
    e.preventDefault();
    setSearching(true);
    try {
      const qs = new URLSearchParams({
        pickupLocation: queryForm.pickupLocation,
        destination: queryForm.destination,
        preferredDate: queryForm.preferredDate,
        packageSize: queryForm.packageSize,
        deliveryFee: queryForm.deliveryFee,
      });
      const res = await apiRequest<{ matches: RouteMatchResult[] }>(`/delivery/matches?${qs.toString()}`);
      setMatchResults(res.matches);
    } catch (err) {
      toast.error('Match search failed', err instanceof Error ? err.message : undefined);
    } finally {
      setSearching(false);
    }
  };

  const handleCreateRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      navigate('/login', { state: { from: '/delivery' } });
      return;
    }
    setBusyId('create-route');
    try {
      await apiRequest('/delivery/routes', {
        method: 'POST',
        body: JSON.stringify({
          ...newRoute,
          stops: newRoute.stops.split(',').map((s) => s.trim()).filter(Boolean),
          maxWeightKg: Number(newRoute.maxWeightKg) || 8,
          deliveryFee: Number(newRoute.deliveryFee) || 0,
        }),
      });
      toast.success('Traveller route published!');
      setRouteModalOpen(false);
      await refresh();
      setTab('routes');
    } catch (err) {
      toast.error('Could not publish route', err instanceof Error ? err.message : undefined);
    } finally {
      setBusyId(null);
    }
  };

  const handleRequestDelivery = async (routeId?: string) => {
    if (!user) {
      navigate('/login', { state: { from: '/delivery' } });
      return;
    }
    setBusyId(routeId || 'req');
    try {
      await apiRequest('/delivery/requests', {
        method: 'POST',
        body: JSON.stringify({
          pickupLocation: queryForm.pickupLocation,
          destination: queryForm.destination,
          preferredDate: queryForm.preferredDate,
          itemDetails: queryForm.itemDetails,
          packageSize: queryForm.packageSize,
          deliveryFee: Number(queryForm.deliveryFee) || 0,
          routeId,
        }),
      });
      toast.success('Delivery request created!', 'Track it under Deliveries.');
      await refresh();
      setTab('deliveries');
    } catch (err) {
      toast.error('Could not request delivery', err instanceof Error ? err.message : undefined);
    } finally {
      setBusyId(null);
    }
  };

  const handleAccept = async (delivery: Delivery) => {
    if (!user) {
      navigate('/login', { state: { from: '/delivery' } });
      return;
    }
    setBusyId(delivery.id);
    try {
      await apiRequest(`/delivery/requests/${delivery.id}/accept`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      toast.success('Delivery accepted!', 'Simulated Pickup & Delivery OTPs generated.');
      await refresh();
    } catch (err) {
      toast.error('Accept failed', err instanceof Error ? err.message : undefined);
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpModal) return;
    setBusyId(otpModal.delivery.id);
    try {
      const endpoint = otpModal.stage === 'pickup' ? 'pickup' : 'complete';
      await apiRequest(`/delivery/requests/${otpModal.delivery.id}/${endpoint}`, {
        method: 'POST',
        body: JSON.stringify({ otp: otpInput.trim() }),
      });
      toast.success(
        otpModal.stage === 'pickup' ? 'Pickup confirmed (simulated)!' : 'Delivery completed (simulated)!',
      );
      setOtpModal(null);
      setOtpInput('');
      await refresh();
    } catch (err) {
      toast.error('OTP verification failed', err instanceof Error ? err.message : undefined);
    } finally {
      setBusyId(null);
    }
  };

  const routes = routesData?.routes || [];
  const deliveries = deliveriesData?.deliveries || [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Prototype Simulation · No Real Parcel Custody or GPS"
        title="Community-Powered Delivery"
        subtitle="Match celebration gifts with people already travelling between cities using deterministic route scoring and simulated OTP handover."
        actions={
          <Button variant="jamun" icon={<Plus className="h-4 w-4" />} onClick={() => setRouteModalOpen(true)}>
            Publish a Trip
          </Button>
        }
      />

      <div className="rounded-2xl bg-mango-50 border border-mango-200 px-4 py-3 text-xs text-mango-700 font-medium">
        <strong>Demonstration Disclaimer:</strong> Route matching, fees, and OTP verification are simulated locally for Winter Hacks 2026. This prototype does not provide real identity verification, insurance, GPS tracking, or commercial courier transport.
      </div>

      <div className="flex gap-2 border-b border-cream-200 pb-2">
        {[
          { id: 'match', label: 'Find Matches', icon: Sparkles },
          { id: 'routes', label: `Active Routes (${routes.length})`, icon: Route },
          { id: 'deliveries', label: `Deliveries (${deliveries.length})`, icon: Package },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id as typeof tab)}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold transition ${
              tab === id ? 'bg-jamun-500 text-white' : 'bg-white text-ink-soft hover:bg-cream-200'
            }`}
          >
            <Icon className="h-4 w-4" /> {label}
          </button>
        ))}
      </div>

      {/* FIND MATCHES TAB */}
      {tab === 'match' && (
        <div className="space-y-6">
          <Card className="p-6">
            <h2 className="font-display font-bold text-lg text-ink mb-4">Score compatible travellers</h2>
            <form onSubmit={handleFindMatches} className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <Input label="Pickup city" required value={queryForm.pickupLocation} onChange={(e) => setQueryForm({ ...queryForm, pickupLocation: e.target.value })} />
              <Input label="Destination city" required value={queryForm.destination} onChange={(e) => setQueryForm({ ...queryForm, destination: e.target.value })} />
              <Input label="Preferred date" type="date" required value={queryForm.preferredDate} onChange={(e) => setQueryForm({ ...queryForm, preferredDate: e.target.value })} />
              <Select label="Package size" value={queryForm.packageSize} onChange={(e) => setQueryForm({ ...queryForm, packageSize: e.target.value as PackageSize })}>
                <option value="small">Small (fits in backpack)</option>
                <option value="medium">Medium (gift box / cabin bag)</option>
                <option value="large">Large (trunk space)</option>
              </Select>
              <Input label="Offered fee (₹, demo)" type="number" min={0} value={queryForm.deliveryFee} onChange={(e) => setQueryForm({ ...queryForm, deliveryFee: e.target.value })} />
              <Input label="Item details" required value={queryForm.itemDetails} onChange={(e) => setQueryForm({ ...queryForm, itemDetails: e.target.value })} />
              <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap gap-2">
                <Button type="submit" loading={searching} icon={<Sparkles className="h-4 w-4" />}>
                  Find Matching Travellers
                </Button>
                <Button type="button" variant="outline" loading={busyId === 'req'} onClick={() => void handleRequestDelivery(undefined)}>
                  Post Open Request
                </Button>
              </div>
            </form>
          </Card>

          {matchResults !== null && (
            <div className="space-y-3">
              <h3 className="font-display font-bold text-ink">Ranked Traveller Matches ({matchResults.length})</h3>
              {matchResults.length === 0 ? (
                <EmptyState icon={<Truck className="h-6 w-6" />} title="No active routes yet" description="Publish a traveller trip first to see deterministic match scores." />
              ) : (
                matchResults.map((m) => (
                  <Card key={m.route.id} className={`p-5 ${m.eligible ? 'border-leaf-200' : 'opacity-75'}`}>
                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                      <div className="space-y-2 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone={m.eligible ? 'leaf' : 'rose'}>
                            {m.eligible ? `Score ${m.score}/100` : `Incompatible (${m.score}/100)`}
                          </Badge>
                          <span className="font-display font-bold text-ink inline-flex items-center gap-1.5">
                            {m.route.origin} <ArrowRight className="h-4 w-4 text-mango-500" /> {m.route.destination}
                          </span>
                          <Badge tone="cream">{m.route.availableCapacity}</Badge>
                        </div>
                        <p className="text-xs text-ink-muted">
                          Traveller: <strong className="text-ink">{m.route.travellerName}</strong> · Date: {formatDate(m.route.travelDate)} · Rate: {formatINR(m.route.deliveryFee)}
                          {m.detourKm !== null && ` · Est. detour: ${m.detourKm} km`}
                        </p>
                        <div className="flex flex-wrap gap-1.5 text-[11px]">
                          <span className="bg-cream-100 px-2 py-0.5 rounded-lg">Route {m.breakdown.routeOverlap}/40</span>
                          <span className="bg-cream-100 px-2 py-0.5 rounded-lg">Detour {m.breakdown.detourScore}/20</span>
                          <span className="bg-cream-100 px-2 py-0.5 rounded-lg">Date {m.breakdown.dateCompatibility}/20</span>
                          <span className="bg-cream-100 px-2 py-0.5 rounded-lg">Capacity {m.breakdown.capacityScore}/10</span>
                          <span className="bg-cream-100 px-2 py-0.5 rounded-lg">Fee {m.breakdown.feeAlignment}/10</span>
                        </div>
                        <ul className="text-xs text-ink-soft space-y-0.5 list-disc pl-4">
                          {m.explanations.map((ex, i) => <li key={i}>{ex}</li>)}
                        </ul>
                      </div>
                      <Button
                        size="sm"
                        variant={m.eligible ? 'leaf' : 'outline'}
                        disabled={!m.eligible}
                        loading={busyId === m.route.id}
                        onClick={() => void handleRequestDelivery(m.route.id)}
                      >
                        Request Delivery
                      </Button>
                    </div>
                  </Card>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* ROUTES TAB */}
      {tab === 'routes' && (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {routes.length === 0 ? (
            <div className="md:col-span-3">
              <EmptyState icon={<Route className="h-6 w-6" />} title="No active traveller routes" description="Share an upcoming inter-city trip to help deliver celebration gifts." />
            </div>
          ) : (
            routes.map((r) => (
              <Card key={r.id} className="p-5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display font-bold text-ink inline-flex items-center gap-1.5">
                    {r.origin} <ArrowRight className="h-4 w-4 text-mango-500" /> {r.destination}
                  </span>
                  <StatusPill status={r.status} />
                </div>
                {r.stops.length > 0 && <p className="text-xs text-ink-muted">Stops: {r.stops.join(', ')}</p>}
                <p className="text-xs text-ink-soft flex items-center gap-1.5">
                  <CalendarDays className="h-3.5 w-3.5 text-mango-600" /> {formatDate(r.travelDate)}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <Badge tone="jamun">{r.availableCapacity} · {r.maxWeightKg} kg</Badge>
                  <Badge tone="leaf">{formatINR(r.deliveryFee)} fee</Badge>
                </div>
                <p className="text-xs text-ink-muted">Traveller: <strong className="text-ink">{r.travellerName}</strong></p>
                {r.notes && <p className="text-xs text-ink-soft italic">&ldquo;{r.notes}&rdquo;</p>}
              </Card>
            ))
          )}
        </div>
      )}

      {/* DELIVERIES TAB */}
      {tab === 'deliveries' && (
        <div className="space-y-4">
          {deliveries.length === 0 ? (
            <EmptyState icon={<Package className="h-6 w-6" />} title="No delivery requests yet" description="Use Find Matches to send a celebration gift along a traveller's route." />
          ) : (
            deliveries.map((d) => {
              const isAssigned = Boolean(user && (d.travellerId === user.id || user.roles.includes('admin')));
              return (
                <Card key={d.id} className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1.5 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusPill status={d.status} />
                      <Badge tone="mango">Simulated</Badge>
                      {typeof d.matchScore === 'number' && <Badge tone="jamun">Match {d.matchScore}/100</Badge>}
                    </div>
                    <h3 className="font-display font-bold text-ink">{d.itemDetails}</h3>
                    <p className="text-xs text-ink-soft">
                      <strong>{d.pickupLocation} → {d.destination}</strong> · {formatDate(d.preferredDate)} · {d.packageSize} · Fee: <strong>{formatINR(d.deliveryFee)}</strong>
                    </p>
                    <p className="text-xs text-ink-muted">
                      Sender: {d.requesterName} {d.travellerName ? `· Traveller: ${d.travellerName}` : '· Unassigned'}
                    </p>
                    {(d.pickupOtp || d.deliveryOtp) && (
                      <div className="inline-flex flex-wrap gap-3 text-xs bg-jamun-50 border border-jamun-200 text-jamun-700 px-3 py-1.5 rounded-xl font-mono mt-1">
                        {d.pickupOtp && <span>Pickup OTP: <strong>{d.pickupOtp}</strong></span>}
                        {d.deliveryOtp && <span>Delivery OTP: <strong>{d.deliveryOtp}</strong></span>}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {d.status === 'requested' && (
                      <Button size="sm" variant="jamun" loading={busyId === d.id} onClick={() => void handleAccept(d)}>
                        Accept Delivery
                      </Button>
                    )}
                    {d.status === 'accepted' && isAssigned && (
                      <Button
                        size="sm"
                        icon={<KeyRound className="h-4 w-4" />}
                        onClick={() => { setOtpInput(''); setOtpModal({ delivery: d, stage: 'pickup' }); }}
                      >
                        Confirm Pickup OTP
                      </Button>
                    )}
                    {d.status === 'picked_up' && isAssigned && (
                      <Button
                        size="sm"
                        variant="leaf"
                        icon={<CheckCircle2 className="h-4 w-4" />}
                        onClick={() => { setOtpInput(''); setOtpModal({ delivery: d, stage: 'complete' }); }}
                      >
                        Confirm Delivery OTP
                      </Button>
                    )}
                  </div>
                </Card>
              );
            })
          )}
        </div>
      )}

      {/* Publish Route Modal */}
      <Modal open={routeModalOpen} onClose={() => setRouteModalOpen(false)} title="Publish Traveller Route" subtitle="Let celebration hosts & guests match gifts along your upcoming journey.">
        <form onSubmit={handleCreateRoute} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <Input label="Origin city" required value={newRoute.origin} onChange={(e) => setNewRoute({ ...newRoute, origin: e.target.value })} />
            <Input label="Destination city" required value={newRoute.destination} onChange={(e) => setNewRoute({ ...newRoute, destination: e.target.value })} />
          </div>
          <Input label="Stops along the way (comma separated)" placeholder="Lonavala, Khopoli" value={newRoute.stops} onChange={(e) => setNewRoute({ ...newRoute, stops: e.target.value })} />
          <div className="grid sm:grid-cols-3 gap-3">
            <Input label="Travel date" type="date" required value={newRoute.travelDate} onChange={(e) => setNewRoute({ ...newRoute, travelDate: e.target.value })} />
            <Select label="Capacity" value={newRoute.availableCapacity} onChange={(e) => setNewRoute({ ...newRoute, availableCapacity: e.target.value as PackageSize })}>
              <option value="small">Small</option>
              <option value="medium">Medium</option>
              <option value="large">Large</option>
            </Select>
            <Input label="Fee (₹, demo)" type="number" min={0} value={newRoute.deliveryFee} onChange={(e) => setNewRoute({ ...newRoute, deliveryFee: e.target.value })} />
          </div>
          <Textarea label="Trip notes (optional)" placeholder="e.g. Driving Saturday morning, happy to carry gift boxes." value={newRoute.notes} onChange={(e) => setNewRoute({ ...newRoute, notes: e.target.value })} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setRouteModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="jamun" loading={busyId === 'create-route'}>Publish Route</Button>
          </div>
        </form>
      </Modal>

      {/* Simulated OTP Modal */}
      <Modal
        open={Boolean(otpModal)}
        onClose={() => setOtpModal(null)}
        title={otpModal?.stage === 'pickup' ? 'Confirm Simulated Pickup OTP' : 'Confirm Simulated Delivery OTP'}
        subtitle="Enter the 6-digit simulated OTP generated for this demo handover."
      >
        <form onSubmit={handleConfirmOtp} className="space-y-4">
          <Input
            label="6-digit OTP"
            required
            maxLength={6}
            placeholder="e.g. 482913"
            value={otpInput}
            onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOtpModal(null)}>Cancel</Button>
            <Button type="submit" variant="leaf" loading={busyId === otpModal?.delivery.id}>
              Verify & Update Status
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
