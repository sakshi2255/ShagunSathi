import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Ban, EyeOff, Globe2, Lock, Sparkles, UserCheck, Users } from 'lucide-react';
import { apiRequest } from '../services/api';
import { useToast } from '../context/ToastContext';
import type { Celebration, CelebrationVisibility, ContributionAccessMode } from '../types';
import { CELEBRATION_CATEGORIES, CONTRIBUTION_ACCESS_META, VISIBILITY_META } from '../utils/constants';
import { Button, Card, ImageUpload, Input, PageHeader, Select, Textarea } from '../components/ui';

const schema = z.object({
  title: z.string().min(3, 'Title must be at least 3 characters'),
  description: z.string().min(5, 'Add a short description for guests'),
  category: z.string().min(1),
  eventDate: z.string().min(4, 'Event date is required'),
  eventTime: z.string().optional(),
  venue: z.string().min(2, 'Venue is required'),
  city: z.string().min(2, 'City is required'),
  welcomeMessage: z.string().optional(),
  slug: z.string().optional(),
});

type FormValues = z.infer<typeof schema>;

export function CreateCelebrationPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const [coverUrl, setCoverUrl] = useState('');
  const [visibility, setVisibility] = useState<CelebrationVisibility>('public');
  const [contributionAccess, setContributionAccess] = useState<ContributionAccessMode>('open');

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      category: 'wedding',
      eventDate: new Date(Date.now() + 21 * 24 * 3600 * 1000).toISOString().slice(0, 10),
    },
  });

  const titleVal = watch('title') || '';
  const slugPreview = titleVal
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 40);

  const onSubmit = async (values: FormValues) => {
    try {
      const res = await apiRequest<{ celebration: Celebration }>('/celebrations', {
        method: 'POST',
        body: JSON.stringify({
          ...values,
          visibility,
          contributionAccess,
          coverImageUrl: coverUrl || undefined,
          slug: values.slug?.trim() || undefined,
        }),
      });
      await qc.invalidateQueries({ queryKey: ['celebrations'] });
      await qc.invalidateQueries({ queryKey: ['me-summary'] });
      toast.success('Celebration created!', 'Add wishlist items and invite guests anytime.');
      navigate(`/celebrations/${res.celebration.slug}`);
    } catch (err) {
      toast.error('Could not create celebration', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div className="max-w-3xl mx-auto">
      <PageHeader
        eyebrow="Host Studio"
        title="Create a Celebration"
        subtitle="Choose exactly who can discover your celebration and who is allowed to reserve gifts or contribute."
      />
      <Card className="p-6 sm:p-8">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
          <div className="space-y-4">
            <Input label="Celebration title" placeholder="e.g. Riya & Kabir Wedding Utsav" error={errors.title?.message} {...register('title')} />
            <div className="grid sm:grid-cols-2 gap-4">
              <Select label="Event category" {...register('category')}>
                {CELEBRATION_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </Select>
              <Input label="Event date" type="date" error={errors.eventDate?.message} {...register('eventDate')} />
            </div>
            <Textarea label="Description for guests" placeholder="Tell guests about the celebration and gifting preferences (e.g. pre-owned welcome!)." error={errors.description?.message} {...register('description')} />
            <div className="grid sm:grid-cols-3 gap-4">
              <Input label="Time (optional)" type="time" {...register('eventTime')} />
              <Input label="Venue" placeholder="e.g. Lotus Courtyard" error={errors.venue?.message} {...register('venue')} />
              <Input label="City" placeholder="e.g. Jaipur" error={errors.city?.message} {...register('city')} />
            </div>
          </div>

          {/* Visibility selector */}
          <div className="pt-4 border-t border-cream-200 space-y-2.5">
            <label className="block text-sm font-display font-bold text-ink">1. Who can discover this celebration?</label>
            <div className="grid sm:grid-cols-3 gap-3">
              {(
                [
                  { id: 'public', icon: Globe2 },
                  { id: 'unlisted', icon: EyeOff },
                  { id: 'private', icon: Lock },
                ] as const
              ).map(({ id, icon: Icon }) => {
                const active = visibility === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setVisibility(id);
                      if (id === 'private') setContributionAccess('invited_only');
                    }}
                    className={`rounded-2xl border-2 p-3.5 text-left transition ${
                      active
                        ? 'border-jamun-500 bg-jamun-50 shadow-sm'
                        : 'border-cream-200 bg-white hover:border-mango-300'
                    }`}
                  >
                    <Icon className={`h-5 w-5 mb-2 ${active ? 'text-jamun-600' : 'text-ink-muted'}`} />
                    <p className="font-display font-bold text-sm text-ink">{VISIBILITY_META[id].label}</p>
                    <p className="text-[11px] text-ink-muted mt-1 leading-snug">{VISIBILITY_META[id].description}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Contribution Access selector */}
          <div className="space-y-2.5">
            <label className="block text-sm font-display font-bold text-ink">2. Who can reserve gifts or contribute? (Independent setting)</label>
            <div className="grid sm:grid-cols-3 gap-3">
              {(
                [
                  { id: 'open', icon: Users },
                  { id: 'invited_only', icon: UserCheck },
                  { id: 'disabled', icon: Ban },
                ] as const
              ).map(({ id, icon: Icon }) => {
                const active = contributionAccess === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setContributionAccess(id)}
                    className={`rounded-2xl border-2 p-3.5 text-left transition ${
                      active
                        ? 'border-mango-500 bg-mango-50 shadow-sm'
                        : 'border-cream-200 bg-white hover:border-mango-300'
                    }`}
                  >
                    <Icon className={`h-5 w-5 mb-2 ${active ? 'text-mango-700' : 'text-ink-muted'}`} />
                    <p className="font-display font-bold text-sm text-ink">{CONTRIBUTION_ACCESS_META[id].label}</p>
                    <p className="text-[11px] text-ink-muted mt-1 leading-snug">{CONTRIBUTION_ACCESS_META[id].description}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <Input
            label="Guest welcome message (optional)"
            placeholder="Shown on the invitation landing page before guests enter their details."
            {...register('welcomeMessage')}
          />
          <Input
            label="Custom share link slug (optional)"
            placeholder={slugPreview || 'my-celebration-2026'}
            hint={`Preview: /celebrations/${slugPreview || 'your-slug'}`}
            {...register('slug')}
          />
          <ImageUpload label="Cover photo (optional — category photograph used if empty)" value={coverUrl} onChange={setCoverUrl} />

          <div className="pt-2 flex justify-end gap-3">
            <Button type="button" variant="outline" onClick={() => navigate(-1)}>
              Cancel
            </Button>
            <Button type="submit" size="lg" loading={isSubmitting} icon={<Sparkles className="h-4 w-4" />}>
              Create Celebration
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
