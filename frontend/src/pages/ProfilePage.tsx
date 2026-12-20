import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Save } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../services/api';
import type { User } from '../types';
import { Badge, Button, Card, Input, PageHeader, Textarea } from '../components/ui';

const ROLE_LIST: Array<'host' | 'guest' | 'seller' | 'traveller'> = ['host', 'guest', 'seller', 'traveller'];

export function ProfilePage() {
  const { user, refreshUser } = useAuth();
  const toast = useToast();
  const [roles, setRoles] = useState<Array<'host' | 'guest' | 'seller' | 'traveller'>>(
    (user?.roles.filter((r) => r !== 'admin') as Array<'host' | 'guest' | 'seller' | 'traveller'>) || ['host', 'guest'],
  );

  const { register, handleSubmit, formState: { isSubmitting } } = useForm({
    defaultValues: {
      name: user?.name || '',
      city: user?.city || '',
      phone: user?.phone || '',
      bio: user?.bio || '',
    },
  });

  const toggle = (role: 'host' | 'guest' | 'seller' | 'traveller') => {
    setRoles((prev) => (prev.includes(role) ? (prev.length > 1 ? prev.filter((r) => r !== role) : prev) : [...prev, role]));
  };

  const onSubmit = async (values: { name: string; city: string; phone: string; bio: string }) => {
    try {
      await apiRequest<{ user: User }>('/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ ...values, roles }),
      });
      await refreshUser();
      toast.success('Profile updated!');
    } catch (err) {
      toast.error('Update failed', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div className="max-w-2xl mx-auto">
      <PageHeader eyebrow="Account Settings" title="Your Profile" subtitle="Update your personal details and active celebration roles." />
      <Card className="p-6 space-y-6">
        <div className="flex items-center gap-4 pb-5 border-b border-cream-200">
          <div className="h-14 w-14 rounded-2xl bg-gradient-to-br from-mango-400 to-jamun-500 text-white flex items-center justify-center font-display font-extrabold text-2xl">
            {user?.name.charAt(0).toUpperCase()}
          </div>
          <div>
            <p className="font-display font-bold text-lg text-ink">{user?.name}</p>
            <p className="text-sm text-ink-muted">{user?.email}</p>
            <div className="flex flex-wrap gap-1.5 mt-1.5">
              {user?.roles.map((r) => <Badge key={r} tone={r === 'admin' ? 'ink' : 'jamun'}>{r}</Badge>)}
              {user?.isDemo && <Badge tone="mango">Demo Account</Badge>}
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input label="Display name" {...register('name', { required: true })} />
          <div className="grid sm:grid-cols-2 gap-4">
            <Input label="City" {...register('city')} />
            <Input label="Phone (optional)" {...register('phone')} />
          </div>
          <Textarea label="Short bio" placeholder="Share a bit about yourself..." {...register('bio')} />

          <div>
            <label className="block text-sm font-medium text-ink mb-2">Active roles</label>
            <div className="flex flex-wrap gap-2">
              {ROLE_LIST.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => toggle(r)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold capitalize border transition ${
                    roles.includes(r)
                      ? 'bg-jamun-500 text-white border-jamun-500'
                      : 'bg-white text-ink-soft border-cream-300'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <Button type="submit" loading={isSubmitting} icon={<Save className="h-4 w-4" />}>
            Save changes
          </Button>
        </form>
      </Card>
    </div>
  );
}
