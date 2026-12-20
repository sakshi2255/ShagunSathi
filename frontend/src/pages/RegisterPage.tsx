import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, useNavigate } from 'react-router-dom';
import { UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Button, Card, Input } from '../components/ui';

const schema = z.object({
  name: z.string().min(2, 'Please enter your full name'),
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  city: z.string().optional(),
});

type FormValues = z.infer<typeof schema>;
const ROLE_OPTIONS: Array<{ value: 'host' | 'guest' | 'seller' | 'traveller'; label: string; desc: string }> = [
  { value: 'host', label: 'Host', desc: 'Plan celebrations & wishlists' },
  { value: 'guest', label: 'Guest', desc: 'Reserve gifts & contribute' },
  { value: 'seller', label: 'Seller', desc: 'List new & pre-owned items' },
  { value: 'traveller', label: 'Traveller', desc: 'Share routes & deliver' },
];

export function RegisterPage() {
  const { register: signUp } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [selectedRoles, setSelectedRoles] = useState<Array<'host' | 'guest' | 'seller' | 'traveller'>>([
    'host',
    'guest',
  ]);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const toggleRole = (role: 'host' | 'guest' | 'seller' | 'traveller') => {
    setSelectedRoles((prev) =>
      prev.includes(role) ? (prev.length > 1 ? prev.filter((r) => r !== role) : prev) : [...prev, role],
    );
  };

  const onSubmit = async (values: FormValues) => {
    setServerError(null);
    try {
      const user = await signUp({ ...values, roles: selectedRoles });
      toast.success(`Welcome to ShagunSaathi, ${user.name.split(' ')[0]}!`);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Registration failed');
    }
  };

  return (
    <div className="max-w-lg mx-auto py-4">
      <Card className="p-6 sm:p-8">
        <h1 className="text-2xl font-display font-extrabold text-ink">Create your account</h1>
        <p className="text-sm text-ink-muted mt-1 mb-6">Join free — pick any roles you plan to use (you can change them anytime).</p>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input label="Full name" placeholder="e.g. Priya Nair" error={errors.name?.message} {...register('name')} />
          <Input label="Email address" type="email" placeholder="priya@example.com" error={errors.email?.message} {...register('email')} />
          <div className="grid sm:grid-cols-2 gap-4">
            <Input label="Password" type="password" placeholder="Min. 6 characters" error={errors.password?.message} {...register('password')} />
            <Input label="City (optional)" placeholder="e.g. Pune" {...register('city')} />
          </div>

          <div>
            <label className="block text-sm font-medium text-ink mb-2">How will you use ShagunSaathi?</label>
            <div className="grid grid-cols-2 gap-2">
              {ROLE_OPTIONS.map((opt) => {
                const active = selectedRoles.includes(opt.value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => toggleRole(opt.value)}
                    className={`rounded-xl border p-3 text-left transition ${
                      active
                        ? 'border-mango-400 bg-mango-50 text-ink shadow-sm'
                        : 'border-cream-300 bg-white text-ink-muted hover:border-cream-300'
                    }`}
                  >
                    <p className="text-sm font-bold">{opt.label}</p>
                    <p className="text-[11px] opacity-80">{opt.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {serverError && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-700 font-medium">
              {serverError}
            </div>
          )}

          <Button type="submit" className="w-full" size="lg" loading={isSubmitting} icon={<UserPlus className="h-4 w-4" />}>
            Create account
          </Button>
        </form>

        <p className="text-sm text-ink-muted text-center mt-5">
          Already have an account?{' '}
          <Link to="/login" className="text-jamun-600 font-semibold hover:underline">
            Sign in
          </Link>
        </p>
      </Card>
    </div>
  );
}
