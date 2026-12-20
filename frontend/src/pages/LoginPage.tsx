import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LogIn, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { DEMO_ACCOUNTS } from '../utils/constants';
import { Button, Card, Input } from '../components/ui';
import { useState } from 'react';

const schema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

type FormValues = z.infer<typeof schema>;

export function LoginPage() {
  const { login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from || '/dashboard';
  const [serverError, setServerError] = useState<string | null>(null);
  const demoMode = (import.meta.env.VITE_DEMO_MODE ?? 'true') !== 'false';

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const onSubmit = async (values: FormValues) => {
    setServerError(null);
    try {
      const user = await login(values.email, values.password);
      toast.success(`Welcome back, ${user.name.split(' ')[0]}!`);
      navigate(from, { replace: true });
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Sign in failed');
    }
  };

  const quickLogin = async (email: string) => {
    setValue('email', email);
    setValue('password', 'Shagun@2026');
    setServerError(null);
    try {
      const user = await login(email, 'Shagun@2026');
      toast.success(`Signed in as ${user.name}`);
      navigate(from, { replace: true });
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Demo account not seeded yet. Run npm run seed.');
    }
  };

  return (
    <div className="max-w-4xl mx-auto grid md:grid-cols-12 gap-6 items-start py-4">
      <Card className="md:col-span-6 p-6 sm:p-8">
        <div className="mb-6">
          <h1 className="text-2xl font-display font-extrabold text-ink">Welcome back!</h1>
          <p className="text-sm text-ink-muted mt-1">Sign in to manage celebrations, wishes, listings, or deliveries.</p>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input label="Email address" type="email" placeholder="you@example.com" error={errors.email?.message} {...register('email')} />
          <Input label="Password" type="password" placeholder="Your password" error={errors.password?.message} {...register('password')} />

          {serverError && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-700 font-medium">
              {serverError}
            </div>
          )}

          <Button type="submit" className="w-full" size="lg" loading={isSubmitting} icon={<LogIn className="h-4 w-4" />}>
            Sign in
          </Button>
        </form>

        <p className="text-sm text-ink-muted text-center mt-5">
          New to ShagunSaathi?{' '}
          <Link to="/register" className="text-jamun-600 font-semibold hover:underline">
            Create a free account
          </Link>
        </p>
      </Card>

      {demoMode && (
        <Card className="md:col-span-6 p-6 bg-gradient-to-br from-cream-50 to-mango-50/70 border-mango-200">
          <div className="flex items-center gap-2 text-mango-700 font-display font-bold mb-1">
            <Sparkles className="h-4 w-4" /> Local Demo Accounts
          </div>
          <p className="text-xs text-ink-muted mb-4">
            One-click sign-in for seeded local demo roles (password: <code className="bg-white px-1.5 py-0.5 rounded border border-cream-300">Shagun@2026</code>). No external OAuth required.
          </p>
          <div className="space-y-2">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                onClick={() => void quickLogin(acc.email)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-left transition hover:scale-[1.01] ${acc.color}`}
              >
                <div>
                  <p className="text-sm font-bold">{acc.role} — {acc.name}</p>
                  <p className="text-xs opacity-80">{acc.email}</p>
                </div>
                <span className="text-xs font-bold">Sign in →</span>
              </button>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
