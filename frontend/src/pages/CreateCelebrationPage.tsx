import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Sparkles } from 'lucide-react';
import { apiRequest } from '../services/api';
import { useToast } from '../context/ToastContext';
import type { Celebration } from '../types';
import { CELEBRATION_CATEGORIES } from '../utils/constants';
import { Button, Card, ImageUpload, Input, PageHeader, Select, Textarea } from '../components/ui';

const schema = z.object({
  title: z.string().min(3, 'Title must be at least 3 characters'),
  description: z.string().min(5, 'Add a short description for guests'),
  category: z.string().min(1),
  eventDate: z.string().min(4, 'Event date is required'),
  eventTime: z.string().optional(),
  venue: z.string().min(2, 'Venue is required'),
  city: z.string().min(2, 'City is required'),
  visibility: z.enum(['public', 'private']),
  slug: z.string().optional(),
});

type FormValues = z.infer<typeof schema>;

export function CreateCelebrationPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const [coverUrl, setCoverUrl] = useState('');

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      category: 'housewarming',
      visibility: 'public',
      eventDate: new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString().slice(0, 10),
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
          coverImageUrl: coverUrl || undefined,
          slug: values.slug?.trim() || undefined,
        }),
      });
      await qc.invalidateQueries({ queryKey: ['celebrations'] });
      await qc.invalidateQueries({ queryKey: ['me-summary'] });
      toast.success('Celebration created!', 'Now add items to your wishlist.');
      navigate(`/celebrations/${res.celebration.slug}`);
    } catch (err) {
      toast.error('Could not create celebration', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div className="max-w-2xl mx-auto">
      <PageHeader
        eyebrow="Host Studio"
        title="Create a Celebration"
        subtitle="Set up your shareable celebration page in seconds — weddings, birthdays, festivals, or housewarmings."
      />
      <Card className="p-6 sm:p-8">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input label="Celebration title" placeholder="e.g. Sharma Housewarming — Griha Pravesh" error={errors.title?.message} {...register('title')} />
          <div className="grid sm:grid-cols-2 gap-4">
            <Select label="Event category" {...register('category')}>
              {CELEBRATION_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>{c.emoji} {c.label}</option>
              ))}
            </Select>
            <Select label="Visibility" {...register('visibility')}>
              <option value="public">Public (listed & shareable)</option>
              <option value="private">Private (only you & admin)</option>
            </Select>
          </div>
          <Textarea label="Description for guests" placeholder="Tell guests about the celebration and gifting preferences (e.g., pre-owned welcome!)." error={errors.description?.message} {...register('description')} />
          <div className="grid sm:grid-cols-2 gap-4">
            <Input label="Event date" type="date" error={errors.eventDate?.message} {...register('eventDate')} />
            <Input label="Time (optional)" type="time" {...register('eventTime')} />
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <Input label="Venue" placeholder="e.g. Lotus Courtyard Clubhouse" error={errors.venue?.message} {...register('venue')} />
            <Input label="City" placeholder="e.g. Pune" error={errors.city?.message} {...register('city')} />
          </div>
          <Input
            label="Custom share link slug (optional)"
            placeholder={slugPreview || 'my-celebration-2026'}
            hint={`Preview: /celebrations/${slugPreview || 'your-slug'}`}
            {...register('slug')}
          />
          <ImageUpload label="Cover photo (optional)" value={coverUrl} onChange={setCoverUrl} />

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
