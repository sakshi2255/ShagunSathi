import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Tag } from 'lucide-react';
import { apiRequest } from '../services/api';
import { useToast } from '../context/ToastContext';
import type { MarketplaceListing } from '../types';
import { CONDITION_LABELS, ITEM_CATEGORIES } from '../utils/constants';
import { Button, Card, ImageUpload, Input, PageHeader, Select, Textarea } from '../components/ui';

const schema = z.object({
  title: z.string().min(3, 'Title must be at least 3 characters'),
  description: z.string().min(10, 'Please add at least 10 characters describing the item'),
  category: z.string().min(2),
  price: z.coerce.number().min(0, 'Price cannot be negative'),
  originalPrice: z.string().optional(),
  condition: z.enum(['brand_new', 'like_new', 'gently_used', 'used', 'needs_repair']),
  location: z.string().min(2, 'Location is required'),
  tags: z.string().optional(),
});

type FormValues = z.infer<typeof schema>;

export function CreateListingPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const sourceEventId = params.get('sourceEventId') || undefined;
  const qc = useQueryClient();
  const toast = useToast();
  const [imageUrl, setImageUrl] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      category: 'Home & Decor',
      condition: sourceEventId ? 'gently_used' : 'like_new',
    },
  });

  const onSubmit = async (values: FormValues) => {
    try {
      const res = await apiRequest<{ listing: MarketplaceListing }>('/marketplace', {
        method: 'POST',
        body: JSON.stringify({
          title: values.title,
          description: values.description,
          category: values.category,
          price: Number(values.price),
          originalPrice: values.originalPrice ? Number(values.originalPrice) : undefined,
          condition: values.condition,
          location: values.location,
          imageUrl: imageUrl || undefined,
          tags: values.tags
            ? values.tags.split(',').map((t) => t.trim()).filter(Boolean).slice(0, 8)
            : [],
          sourceEventId,
        }),
      });
      await qc.invalidateQueries({ queryKey: ['marketplace'] });
      await qc.invalidateQueries({ queryKey: ['me-summary'] });
      toast.success('Listing published!', sourceEventId ? 'Relisted from your celebration!' : undefined);
      navigate(`/marketplace/${res.listing.id}`);
    } catch (err) {
      toast.error('Could not publish listing', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div className="max-w-2xl mx-auto">
      <PageHeader
        eyebrow={sourceEventId ? 'Post-Event Relist' : 'Seller Studio'}
        title={sourceEventId ? 'Relist Celebration Item' : 'List a Product'}
        subtitle="Help unused gifts and gently used decor find their next happy celebration."
      />
      <Card className="p-6 sm:p-8">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input label="Product title" placeholder="e.g. Brass Urli & Diya Set (7 pcs)" error={errors.title?.message} {...register('title')} />
          <Textarea label="Description" placeholder="Mention condition, usage history, dimensions, and what's included." error={errors.description?.message} {...register('description')} />
          <div className="grid sm:grid-cols-2 gap-4">
            <Select label="Category" {...register('category')}>
              {ITEM_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </Select>
            <Select label="Condition" {...register('condition')}>
              {Object.entries(CONDITION_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
          </div>
          <div className="grid sm:grid-cols-3 gap-4">
            <Input label="Asking price (₹)" type="number" min={0} error={errors.price?.message} {...register('price')} />
            <Input label="Original MRP (₹, optional)" type="number" min={0} {...register('originalPrice')} />
            <Input label="City / location" placeholder="e.g. Mumbai" error={errors.location?.message} {...register('location')} />
          </div>
          <Input label="Search tags (comma separated)" placeholder="brass, diya, diwali, housewarming" {...register('tags')} />
          <ImageUpload label="Product photo (optional)" value={imageUrl} onChange={setImageUrl} />

          <div className="pt-2 flex justify-end gap-3">
            <Button type="button" variant="outline" onClick={() => navigate(-1)}>Cancel</Button>
            <Button type="submit" variant="leaf" size="lg" loading={isSubmitting} icon={<Tag className="h-4 w-4" />}>
              Publish Listing
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
