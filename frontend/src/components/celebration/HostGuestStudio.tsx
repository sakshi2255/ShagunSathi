import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Ban,
  Check,
  CheckCircle2,
  Copy,
  Download,
  EyeOff,
  Globe2,
  Lock,
  Plus,
  RefreshCw,
  Save,
  Search,
  Share2,
  Trash2,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { apiRequest, getStoredToken } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import type {
  AccessRequestRecord,
  Celebration,
  CelebrationVisibility,
  ContributionAccessMode,
  GuestCategory,
  GuestMetrics,
  GuestRecord,
  GuestStatus,
} from '../../types';
import {
  CONTRIBUTION_ACCESS_META,
  formatDate,
  formatINR,
  GUEST_CATEGORY_LABELS,
  GUEST_STATUS_LABELS,
  VISIBILITY_META,
} from '../../utils/constants';
import { Badge, Button, Card, Input, Modal, Select, StatusPill, Textarea } from '../ui';

export function HostGuestListPanel({
  celebration,
  onChanged,
}: {
  celebration: Celebration;
  onChanged: () => void;
}) {
  const toast = useToast();
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [catFilter, setCatFilter] = useState('all');
  const [addOpen, setAddOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [editGuest, setEditGuest] = useState<GuestRecord | null>(null);
  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    category: 'friends' as GuestCategory,
    status: 'invited' as GuestStatus,
    canContribute: true,
    notes: '',
  });
  const [bulkText, setBulkText] = useState('');

  const { data } = useQuery({
    queryKey: ['event-guests', celebration.id, search, statusFilter, catFilter],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (statusFilter !== 'all') qs.set('status', statusFilter);
      if (catFilter !== 'all') qs.set('category', catFilter);
      return apiRequest<{ guests: GuestRecord[]; metrics: GuestMetrics }>(
        `/celebrations/${celebration.id}/guests?${qs.toString()}`,
      );
    },
  });

  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: ['event-guests', celebration.id] });
    onChanged();
  };

  const handleSaveGuest = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (editGuest) {
        await apiRequest(`/celebrations/${celebration.id}/guests/${editGuest.id}`, {
          method: 'PATCH',
          body: JSON.stringify(form),
        });
        toast.success('Guest updated');
      } else {
        await apiRequest(`/celebrations/${celebration.id}/guests`, {
          method: 'POST',
          body: JSON.stringify(form),
        });
        toast.success('Guest added to private list');
      }
      setAddOpen(false);
      setEditGuest(null);
      setForm({ fullName: '', email: '', phone: '', category: 'friends', status: 'invited', canContribute: true, notes: '' });
      await refresh();
    } catch (err) {
      toast.error('Could not save guest', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const handleBulkAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const lines = bulkText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const parsed = lines
      .map((line) => {
        const [fullName = '', email = '', phone = '', category = 'friends'] = line.split(',').map((p) => p.trim());
        const validCats = Object.keys(GUEST_CATEGORY_LABELS);
        return {
          fullName,
          email: email || undefined,
          phone: phone || undefined,
          category: (validCats.includes(category) ? category : 'friends') as GuestCategory,
          status: 'invited' as GuestStatus,
          canContribute: true,
        };
      })
      .filter((g) => g.fullName.length >= 2 && (g.email || g.phone));

    if (parsed.length === 0) {
      toast.error('No valid rows found', 'Use format: Name, email, phone, category');
      return;
    }

    setBusy(true);
    try {
      const res = await apiRequest<{ added: GuestRecord[]; skipped: Array<{ fullName: string; reason: string }> }>(
        `/celebrations/${celebration.id}/guests/bulk`,
        { method: 'POST', body: JSON.stringify({ guests: parsed }) },
      );
      toast.success(`Added ${res.added.length} guest(s)`, res.skipped.length ? `${res.skipped.length} duplicate(s) skipped.` : undefined);
      setBulkOpen(false);
      setBulkText('');
      await refresh();
    } catch (err) {
      toast.error('Bulk import failed', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeGuest = async (guest: GuestRecord) => {
    try {
      await apiRequest(`/celebrations/${celebration.id}/guests/${guest.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'rejected', canContribute: false }),
      });
      toast.success(`Access revoked for ${guest.fullName}`);
      await refresh();
    } catch (err) {
      toast.error('Revoke failed', err instanceof Error ? err.message : undefined);
    }
  };

  const handleRemove = async (guest: GuestRecord) => {
    try {
      await apiRequest(`/celebrations/${celebration.id}/guests/${guest.id}`, { method: 'DELETE' });
      toast.success(`Removed ${guest.fullName}`);
      await refresh();
    } catch (err) {
      toast.error('Delete failed', err instanceof Error ? err.message : undefined);
    }
  };

  const handleExportCsv = async () => {
    const token = getStoredToken();
    const base = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');
    const res = await fetch(`${base}/celebrations/${celebration.id}/guests/export`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      toast.error('CSV export failed');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `guests-${celebration.slug}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Guest list exported as CSV');
  };

  const guests = data?.guests || [];
  const metrics = data?.metrics;

  return (
    <div className="space-y-4">
      {metrics && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Card className="p-3.5"><p className="text-[11px] text-ink-muted">Total Invited</p><p className="text-2xl font-display font-extrabold text-ink">{metrics.totalInvited}</p></Card>
          <Card className="p-3.5"><p className="text-[11px] text-ink-muted">Accessed Link</p><p className="text-2xl font-display font-extrabold text-jamun-600">{metrics.accessedCount}</p></Card>
          <Card className="p-3.5"><p className="text-[11px] text-ink-muted">Approved</p><p className="text-2xl font-display font-extrabold text-leaf-600">{metrics.approvedGuests}</p></Card>
          <Card className="p-3.5"><p className="text-[11px] text-ink-muted">Contributed</p><p className="text-2xl font-display font-extrabold text-mango-600">{metrics.contributedGuestCount}</p></Card>
        </div>
      )}

      <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="h-4 w-4 text-ink-light absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, phone..."
              className="w-full rounded-xl border border-cream-300 pl-9 pr-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-mango-400"
            />
          </div>
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-36 !py-2 !text-xs">
            <option value="all">All statuses</option>
            {Object.entries(GUEST_STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
          <Select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="w-36 !py-2 !text-xs">
            <option value="all">All groups</option>
            {Object.entries(GUEST_CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" icon={<Upload className="h-3.5 w-3.5" />} onClick={() => setBulkOpen(true)}>Bulk / CSV</Button>
          <Button size="sm" variant="outline" icon={<Download className="h-3.5 w-3.5" />} onClick={() => void handleExportCsv()}>Export CSV</Button>
          <Button
            size="sm"
            icon={<Plus className="h-3.5 w-3.5" />}
            onClick={() => {
              setEditGuest(null);
              setForm({ fullName: '', email: '', phone: '', category: 'friends', status: 'invited', canContribute: true, notes: '' });
              setAddOpen(true);
            }}
          >
            Add Guest
          </Button>
        </div>
      </Card>

      <Card className="p-4 overflow-x-auto">
        <p className="text-[11px] text-ink-muted mb-3">
          Private Host View — Guest emails, phone numbers, and this complete list are NEVER shown to other guests or public visitors.
        </p>
        {guests.length === 0 ? (
          <p className="text-sm text-ink-muted py-6 text-center">No guests match your filters yet. Add guests individually or paste CSV rows.</p>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="text-ink-muted border-b border-cream-200">
              <tr>
                <th className="py-2 pr-3">Guest</th>
                <th className="py-2 pr-3">Contact</th>
                <th className="py-2 pr-3">Group</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 pr-3">Accessed</th>
                <th className="py-2 pr-3">Contributed</th>
                <th className="py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cream-100">
              {guests.map((g) => (
                <tr key={g.id}>
                  <td className="py-2.5 pr-3">
                    <p className="font-semibold text-ink">{g.fullName}</p>
                    {g.notes && <p className="text-[11px] text-ink-muted truncate max-w-[180px]">{g.notes}</p>}
                  </td>
                  <td className="py-2.5 pr-3 text-ink-soft">
                    {g.email && <p>{g.email}</p>}
                    {g.phone && <p className="font-mono text-[11px]">{g.phone}</p>}
                  </td>
                  <td className="py-2.5 pr-3"><Badge tone="cream">{GUEST_CATEGORY_LABELS[g.category] || g.category}</Badge></td>
                  <td className="py-2.5 pr-3">
                    <Badge tone={g.status === 'rejected' ? 'rose' : g.status === 'pending' ? 'mango' : 'leaf'}>
                      {GUEST_STATUS_LABELS[g.status] || g.status}
                    </Badge>
                  </td>
                  <td className="py-2.5 pr-3">{g.hasAccessed ? <span className="text-leaf-700 font-semibold">Yes ({g.accessCount}×)</span> : <span className="text-ink-light">Not yet</span>}</td>
                  <td className="py-2.5 pr-3 font-semibold text-jamun-700">{g.contributedTotal > 0 ? formatINR(g.contributedTotal) : '—'}</td>
                  <td className="py-2.5 text-right whitespace-nowrap space-x-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditGuest(g);
                        setForm({
                          fullName: g.fullName,
                          email: g.email || '',
                          phone: g.phone || '',
                          category: g.category,
                          status: g.status,
                          canContribute: g.canContribute,
                          notes: g.notes || '',
                        });
                        setAddOpen(true);
                      }}
                      className="text-jamun-600 font-semibold hover:underline px-1.5"
                    >
                      Edit
                    </button>
                    {g.status !== 'rejected' && (
                      <button
                        type="button"
                        onClick={() => void handleRevokeGuest(g)}
                        className="text-mango-700 font-semibold hover:underline px-1.5"
                        title="Revoke access"
                      >
                        Revoke
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleRemove(g)}
                      className="text-rose-600 hover:bg-rose-50 p-1 rounded"
                      title="Remove guest"
                    >
                      <Trash2 className="h-3.5 w-3.5 inline" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title={editGuest ? 'Edit Guest' : 'Add Invited Guest'}>
        <form onSubmit={handleSaveGuest} className="space-y-3.5">
          <Input label="Full name" required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
          <div className="grid sm:grid-cols-2 gap-3">
            <Input label="Email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            <Input label="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <Select label="Category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as GuestCategory })}>
              {Object.entries(GUEST_CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
            <Select label="Status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as GuestStatus })}>
              {Object.entries(GUEST_STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-ink">
            <input type="checkbox" checked={form.canContribute} onChange={(e) => setForm({ ...form, canContribute: e.target.checked })} className="rounded" />
            Allow this guest to reserve gifts and make simulated contributions
          </label>
          <Textarea label="Notes (optional)" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>Cancel</Button>
            <Button type="submit" loading={busy}>{editGuest ? 'Save Changes' : 'Add Guest'}</Button>
          </div>
        </form>
      </Modal>

      <Modal open={bulkOpen} onClose={() => setBulkOpen(false)} title="Bulk Add / CSV Import Guests" subtitle="One guest per line: Full Name, email, phone, category (friends/relatives/brides_family/grooms_family/colleagues/other)">
        <form onSubmit={handleBulkAdd} className="space-y-4">
          <Textarea
            rows={6}
            placeholder={"Neha Gupta, neha@example.com, 9876500001, brides_family\nArjun Mehta, , 9876500002, grooms_family"}
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setBulkOpen(false)}>Cancel</Button>
            <Button type="submit" loading={busy}>Import Guests</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function HostAccessRequestsPanel({
  celebration,
  onChanged,
}: {
  celebration: Celebration;
  onChanged: () => void;
}) {
  const toast = useToast();
  const qc = useQueryClient();
  const [busyId, setBusyId] = useState<string | null>(null);

  const { data } = useQuery({
    queryKey: ['event-access-requests', celebration.id],
    queryFn: () => apiRequest<{ requests: AccessRequestRecord[] }>(`/celebrations/${celebration.id}/access-requests`),
  });

  const handleAction = async (id: string, action: 'approve' | 'reject') => {
    setBusyId(id);
    try {
      await apiRequest(`/celebrations/${celebration.id}/access-requests/${id}/${action}`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      toast.success(action === 'approve' ? 'Request approved & added to guest list!' : 'Request rejected');
      await qc.invalidateQueries({ queryKey: ['event-access-requests', celebration.id] });
      await qc.invalidateQueries({ queryKey: ['event-guests', celebration.id] });
      onChanged();
    } catch (err) {
      toast.error('Action failed', err instanceof Error ? err.message : undefined);
    } finally {
      setBusyId(null);
    }
  };

  const requests = data?.requests || [];

  return (
    <Card className="p-5 space-y-4">
      <div>
        <h3 className="font-display font-bold text-lg text-ink">Access Requests</h3>
        <p className="text-xs text-ink-muted">Review visitors who opened your link and asked to join the guest list.</p>
      </div>
      {requests.length === 0 ? (
        <p className="text-sm text-ink-muted py-6 text-center">No access requests right now.</p>
      ) : (
        <div className="space-y-3">
          {requests.map((r) => (
            <div key={r.id} className="p-4 rounded-xl bg-cream-50 border border-cream-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display font-bold text-sm text-ink">{r.fullName}</span>
                  <Badge tone="jamun">{r.relationship}</Badge>
                  <StatusPill status={r.status} />
                </div>
                <p className="text-xs text-ink-muted">
                  {[r.email, r.phone].filter(Boolean).join(' · ')} · Requested {formatDate(r.createdAt)}
                </p>
                {r.message && <p className="text-xs text-ink-soft italic">&ldquo;{r.message}&rdquo;</p>}
              </div>
              {r.status === 'pending' && (
                <div className="flex gap-2">
                  <Button size="sm" variant="leaf" loading={busyId === r.id} icon={<Check className="h-3.5 w-3.5" />} onClick={() => void handleAction(r.id, 'approve')}>
                    Approve
                  </Button>
                  <Button size="sm" variant="outline" loading={busyId === r.id} icon={<X className="h-3.5 w-3.5" />} onClick={() => void handleAction(r.id, 'reject')}>
                    Reject
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

export function HostShareAndPrivacyPanel({
  celebration,
  onChanged,
}: {
  celebration: Celebration;
  onChanged: () => void;
}) {
  const toast = useToast();
  const [visibility, setVisibility] = useState<CelebrationVisibility>(celebration.visibility);
  const [contributionAccess, setContributionAccess] = useState<ContributionAccessMode>(celebration.contributionAccess || 'open');
  const [linkEnabled, setLinkEnabled] = useState(celebration.invitationLinkEnabled ?? true);
  const [welcomeMessage, setWelcomeMessage] = useState(celebration.welcomeMessage || '');
  const [saving, setSaving] = useState(false);

  const inviteUrl = `${window.location.origin}/celebrations/${celebration.slug}${celebration.invitationToken ? `?invite=${celebration.invitationToken}` : ''}`;
  const personalizedMsg = `You're warmly invited to ${celebration.title} on ${formatDate(celebration.eventDate)} in ${celebration.city}! View details & our thoughtful wishlist here: ${inviteUrl}`;

  const copy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} copied!`);
    } catch {
      toast.info(label, text);
    }
  };

  const nativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: celebration.title, text: personalizedMsg, url: inviteUrl });
      } catch {
        // cancelled
      }
    } else {
      await copy(personalizedMsg, 'Invitation message');
    }
  };

  const saveSettings = async () => {
    setSaving(true);
    try {
      await apiRequest(`/celebrations/${celebration.id}/access-settings`, {
        method: 'PATCH',
        body: JSON.stringify({ visibility, contributionAccess, invitationLinkEnabled: linkEnabled, welcomeMessage }),
      });
      toast.success('Privacy & access settings updated!');
      onChanged();
    } catch (err) {
      toast.error('Save failed', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const regenerateLink = async () => {
    setSaving(true);
    try {
      await apiRequest(`/celebrations/${celebration.id}/invitation-links/regenerate`, { method: 'POST' });
      toast.success('Invitation link regenerated!', 'Old invitation token is now revoked.');
      onChanged();
    } catch (err) {
      toast.error('Could not regenerate link', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card className="p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display font-bold text-lg text-ink">Share Invitation Link</h3>
            <p className="text-xs text-ink-muted">Share on WhatsApp or email. Possession of a link never exposes your guest list.</p>
          </div>
          <Badge tone={linkEnabled ? 'leaf' : 'rose'}>
            {linkEnabled ? 'Link Active' : 'Link Paused'}
          </Badge>
        </div>

        <div className="p-3 rounded-xl bg-cream-50 border border-cream-200 font-mono text-xs break-all text-ink-soft">
          {inviteUrl}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button size="sm" icon={<Copy className="h-3.5 w-3.5" />} onClick={() => void copy(inviteUrl, 'Invitation link')}>Copy Link</Button>
          <Button size="sm" variant="leaf" icon={<Share2 className="h-3.5 w-3.5" />} onClick={() => void nativeShare()}>Share Invitation</Button>
          <Button size="sm" variant="outline" icon={<CheckCircle2 className="h-3.5 w-3.5" />} onClick={() => void copy(personalizedMsg, 'Personalized message')}>Copy Message</Button>
          <Button size="sm" variant="ghost" loading={saving} icon={<RefreshCw className="h-3.5 w-3.5" />} onClick={() => void regenerateLink()}>Regenerate Link</Button>
        </div>
      </Card>

      <Card className="p-5 sm:p-6 space-y-5">
        <h3 className="font-display font-bold text-lg text-ink">Privacy &amp; Access Controls</h3>

        <div className="space-y-2">
          <label className="text-xs font-bold uppercase tracking-wider text-ink-muted">Visibility (Discovery)</label>
          <div className="grid sm:grid-cols-3 gap-3">
            {(
              [
                { id: 'public', icon: Globe2 },
                { id: 'unlisted', icon: EyeOff },
                { id: 'private', icon: Lock },
              ] as const
            ).map(({ id, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setVisibility(id)}
                className={`rounded-xl border-2 p-3 text-left transition ${visibility === id ? 'border-jamun-500 bg-jamun-50' : 'border-cream-200 bg-white'}`}
              >
                <Icon className="h-4 w-4 text-jamun-600 mb-1" />
                <p className="text-sm font-bold text-ink">{VISIBILITY_META[id].label}</p>
                <p className="text-[11px] text-ink-muted">{VISIBILITY_META[id].description}</p>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <label className="text-xs font-bold uppercase tracking-wider text-ink-muted">Contribution Access (Participation)</label>
          <div className="grid sm:grid-cols-3 gap-3">
            {(
              [
                { id: 'open', icon: Users },
                { id: 'invited_only', icon: UserCheck },
                { id: 'disabled', icon: Ban },
              ] as const
            ).map(({ id, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setContributionAccess(id)}
                className={`rounded-xl border-2 p-3 text-left transition ${contributionAccess === id ? 'border-mango-500 bg-mango-50' : 'border-cream-200 bg-white'}`}
              >
                <Icon className="h-4 w-4 text-mango-700 mb-1" />
                <p className="text-sm font-bold text-ink">{CONTRIBUTION_ACCESS_META[id].label}</p>
                <p className="text-[11px] text-ink-muted">{CONTRIBUTION_ACCESS_META[id].description}</p>
              </button>
            ))}
          </div>
        </div>

        <label className="flex items-center gap-2 text-sm font-medium text-ink">
          <input type="checkbox" checked={linkEnabled} onChange={(e) => setLinkEnabled(e.target.checked)} />
          Invitation link enabled (uncheck to temporarily pause new link access)
        </label>

        <Textarea
          label="Invitation welcome message"
          placeholder="Shown on the guest identification screen for private invitations."
          value={welcomeMessage}
          onChange={(e) => setWelcomeMessage(e.target.value)}
        />

        <Button loading={saving} icon={<Save className="h-4 w-4" />} onClick={() => void saveSettings()}>
          Save Privacy Settings
        </Button>
      </Card>
    </div>
  );
}
