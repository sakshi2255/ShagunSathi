import { useState } from 'react';
import { CheckCircle2, Lock, MailCheck, Send, ShieldAlert, UserPlus } from 'lucide-react';
import { apiRequest } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import type { Celebration } from '../../types';
import { celebrationFallbackImage, formatDate, resolveImageUrl, setGuestAccessToken } from '../../utils/constants';
import { Badge, Button, Card, Input, Textarea } from '../ui';

export function GuestAccessGate({
  celebration,
  inviteToken,
  mode = 'full_gate',
  onVerified,
  onCancel,
}: {
  celebration: Celebration;
  inviteToken?: string;
  mode?: 'full_gate' | 'contribute_gate';
  onVerified: () => void;
  onCancel?: () => void;
}) {
  const toast = useToast();
  const [step, setStep] = useState<'identify' | 'not_invited' | 'requested'>('identify');
  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({ fullName: '', email: '', phone: '' });
  const [reqForm, setReqForm] = useState({ relationship: '', message: '' });
  const [denialMessage, setDenialMessage] = useState("Looks like you haven't received an invitation yet.");

  const cover = resolveImageUrl(celebration.coverImageUrl) || celebrationFallbackImage(celebration.category);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiRequest<
        | { eligible: true; accessToken: string; guest: { fullName: string }; verificationNotice: string }
        | { eligible: false; message: string }
      >(`/celebrations/${celebration.id}/guest-access`, {
        method: 'POST',
        body: JSON.stringify({
          fullName: form.fullName,
          email: form.email || undefined,
          phone: form.phone || undefined,
          inviteToken: inviteToken || undefined,
          demoConfirm: true,
        }),
      });

      if (res.eligible) {
        setGuestAccessToken(celebration.id, res.accessToken);
        toast.success(`Welcome, ${res.guest.fullName}!`, res.verificationNotice);
        onVerified();
      } else {
        setDenialMessage(res.message);
        setStep('not_invited');
      }
    } catch (err) {
      toast.error('Verification error', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const handleRequestAccess = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest(`/celebrations/${celebration.id}/access-requests`, {
        method: 'POST',
        body: JSON.stringify({
          fullName: form.fullName,
          email: form.email || undefined,
          phone: form.phone || undefined,
          relationship: reqForm.relationship,
          message: reqForm.message || undefined,
        }),
      });
      setStep('requested');
      toast.success('Invitation request sent!');
    } catch (err) {
      toast.error('Could not submit request', err instanceof Error ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const cardContent = (
    <div className="space-y-5">
      <div className="rounded-xl bg-mango-50 border border-mango-200 px-3.5 py-2.5 text-[11px] text-mango-700 leading-relaxed flex items-start gap-2">
        <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
        <span>
          <strong>Prototype Verification Notice:</strong> Matching checks your email or phone locally against the host&apos;s guest list at ₹0 cost. No real SMS or email OTP is dispatched.
        </span>
      </div>

      {step === 'identify' && (
        <form onSubmit={handleVerify} className="space-y-4">
          <Input
            label="Full name"
            required
            placeholder="e.g. Priya Verma"
            value={form.fullName}
            onChange={(e) => setForm({ ...form, fullName: e.target.value })}
          />
          <div className="grid sm:grid-cols-2 gap-3">
            <Input
              label="Email address"
              type="email"
              placeholder="priya@example.com"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
            <Input
              label="Phone number"
              type="tel"
              placeholder="9876543210"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
          </div>
          <p className="text-[11px] text-ink-muted">Provide at least your email address or phone number used on your invitation.</p>
          <div className="flex flex-wrap gap-2 justify-end">
            {onCancel && (
              <Button type="button" variant="outline" onClick={onCancel}>
                Cancel
              </Button>
            )}
            <Button type="submit" variant="jamun" loading={busy} icon={<MailCheck className="h-4 w-4" />}>
              Verify Invitation
            </Button>
          </div>
        </form>
      )}

      {step === 'not_invited' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-gulabi-50 border border-gulabi-200 p-4 text-center space-y-1">
            <Lock className="h-6 w-6 text-gulabi-600 mx-auto" />
            <p className="font-display font-bold text-ink">{denialMessage}</p>
            <p className="text-xs text-ink-soft">
              You can request an invitation directly from the host. Access is granted only after host approval.
            </p>
          </div>

          <form onSubmit={handleRequestAccess} className="space-y-3">
            <Input
              label="Relationship with host / couple"
              required
              placeholder="e.g. Groom's cousin, College friend, Neighbour"
              value={reqForm.relationship}
              onChange={(e) => setReqForm({ ...reqForm, relationship: e.target.value })}
            />
            <Textarea
              label="Short message to host (optional)"
              placeholder="Hi! Excited to celebrate with you!"
              value={reqForm.message}
              onChange={(e) => setReqForm({ ...reqForm, message: e.target.value })}
            />
            <div className="flex flex-wrap justify-between gap-2 pt-1">
              <Button type="button" variant="ghost" size="sm" onClick={() => setStep('identify')}>
                ← Try different contact
              </Button>
              <Button type="submit" variant="primary" loading={busy} icon={<UserPlus className="h-4 w-4" />}>
                Request Invitation
              </Button>
            </div>
          </form>
        </div>
      )}

      {step === 'requested' && (
        <div className="text-center py-6 space-y-3">
          <div className="h-12 w-12 rounded-2xl bg-leaf-100 text-leaf-700 flex items-center justify-center mx-auto">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <h3 className="font-display font-bold text-lg text-ink">Request sent!</h3>
          <p className="text-sm text-ink-soft max-w-md mx-auto">
            Your invitation request has been sent to the host. You will receive access once it is approved.
          </p>
          <div className="pt-2 flex justify-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setStep('identify')}>
              Check approval status
            </Button>
            {onCancel && (
              <Button variant="ghost" size="sm" onClick={onCancel}>
                Close
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );

  if (mode === 'contribute_gate') {
    return cardContent;
  }

  return (
    <div className="max-w-xl mx-auto py-4">
      <Card className="overflow-hidden shadow-warm">
        <div className="relative h-48 overflow-hidden bg-cream-200">
          <img src={cover} alt={celebration.title} className="h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-ink/80 via-ink/35 to-transparent" />
          <div className="absolute top-3 left-3">
            <Badge tone="jamun" className="bg-white/95">
              <Lock className="h-3 w-3" /> Private Celebration
            </Badge>
          </div>
          <div className="absolute bottom-4 left-5 right-5 text-white">
            <p className="text-xs font-semibold uppercase tracking-wider text-mango-200">
              {formatDate(celebration.eventDate)} · {celebration.city}
            </p>
            <h1 className="text-2xl sm:text-3xl font-display font-extrabold leading-tight mt-0.5">
              Welcome to {celebration.title}!
            </h1>
          </div>
        </div>

        <div className="p-6 space-y-5">
          <p className="text-sm text-ink-soft leading-relaxed">
            {celebration.welcomeMessage ||
              celebration.description ||
              `Hosted by ${celebration.hostName}. Please verify your invitation to view the private wishlist.`}
          </p>
          {cardContent}
          <p className="text-[11px] text-center text-ink-muted flex items-center justify-center gap-1 pt-2 border-t border-cream-200">
            <Send className="h-3 w-3" /> Private guest lists and phone numbers are never shared with other guests.
          </p>
        </div>
      </Card>
    </div>
  );
}
