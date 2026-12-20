import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Bell,
  Gift,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Truck,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/api';
import type { NotificationItem } from '../types';
import { Button } from './ui';

export function BrandLogo({ compact = false }: { compact?: boolean }) {
  return (
    <Link to="/" className="inline-flex items-center gap-2.5 group shrink-0">
      <div className="h-9 w-9 rounded-2xl bg-gradient-to-br from-mango-400 via-gulabi-400 to-jamun-500 flex items-center justify-center shadow-pop text-white transition-transform group-hover:rotate-6">
        <Gift className="h-5 w-5" />
      </div>
      {!compact && (
        <div className="leading-tight">
          <span className="font-display font-extrabold text-lg text-ink tracking-tight">
            Shagun<span className="text-jamun-500">Saathi</span>
          </span>
          <span className="hidden sm:block text-[10px] font-medium text-ink-muted -mt-0.5">
            Har celebration ka apna Saathi!
          </span>
        </div>
      )}
    </Link>
  );
}

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, logout, hasRole } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const { data: notifData } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => apiRequest<{ notifications: NotificationItem[] }>('/notifications'),
    enabled: Boolean(user),
    refetchInterval: 20000,
  });

  const unreadCount = notifData?.notifications.filter((n) => !n.read).length ?? 0;

  const navLinks = [
    { to: '/celebrations', label: 'Celebrations', icon: Sparkles },
    { to: '/marketplace', label: 'Marketplace', icon: ShoppingBag },
    { to: '/delivery', label: 'Delivery', icon: Truck },
    ...(user ? [{ to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard }] : []),
    ...(user && hasRole('admin') ? [{ to: '/admin', label: 'Admin', icon: ShieldCheck }] : []),
  ];

  const handleLogout = () => {
    logout();
    setMobileOpen(false);
    navigate('/');
  };

  return (
    <div className="min-h-screen flex flex-col bg-cream-100">
      <header className="sticky top-0 z-40 glass-nav border-b border-cream-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <BrandLogo />

          <nav className="hidden md:flex items-center gap-1">
            {navLinks.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-semibold transition ${
                    isActive
                      ? 'bg-mango-100 text-mango-700'
                      : 'text-ink-soft hover:bg-cream-200/70 hover:text-ink'
                  }`
                }
              >
                <Icon className="h-4 w-4" />
                {label}
              </NavLink>
            ))}
          </nav>

          <div className="hidden md:flex items-center gap-2">
            {user ? (
              <>
                <Link
                  to="/notifications"
                  className="relative p-2 rounded-xl text-ink-soft hover:bg-cream-200 transition"
                  aria-label="Notifications"
                >
                  <Bell className="h-5 w-5" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 h-4 min-w-[16px] px-1 rounded-full bg-gulabi-500 text-white text-[10px] font-bold flex items-center justify-center">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </Link>
                <Link
                  to="/profile"
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-cream-200 hover:border-mango-300 text-sm font-semibold text-ink transition"
                >
                  <span className="h-6 w-6 rounded-lg bg-jamun-100 text-jamun-700 flex items-center justify-center text-xs font-bold">
                    {user.name.charAt(0).toUpperCase()}
                  </span>
                  <span className="max-w-[110px] truncate">{user.name.split(' ')[0]}</span>
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="p-2 rounded-xl text-ink-muted hover:bg-gulabi-50 hover:text-gulabi-600 transition"
                  title="Sign out"
                  aria-label="Sign out"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </>
            ) : (
              <>
                <Link to="/login">
                  <Button variant="ghost" size="sm">
                    Sign in
                  </Button>
                </Link>
                <Link to="/register">
                  <Button variant="primary" size="sm">
                    Join free
                  </Button>
                </Link>
              </>
            )}
          </div>

          <div className="flex md:hidden items-center gap-1.5">
            {user && (
              <Link
                to="/notifications"
                className="relative p-2 rounded-xl text-ink-soft hover:bg-cream-200"
                aria-label="Notifications"
              >
                <Bell className="h-5 w-5" />
                {unreadCount > 0 && (
                  <span className="absolute top-0.5 right-0.5 h-3.5 min-w-[14px] px-0.5 rounded-full bg-gulabi-500 text-white text-[9px] font-bold flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </Link>
            )}
            <button
              type="button"
              onClick={() => setMobileOpen((o) => !o)}
              className="p-2 rounded-xl text-ink hover:bg-cream-200"
              aria-label="Toggle menu"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div className="md:hidden border-t border-cream-200 bg-cream-50 px-4 py-3 space-y-1">
            {navLinks.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold ${
                    isActive ? 'bg-mango-100 text-mango-700' : 'text-ink-soft'
                  }`
                }
              >
                <Icon className="h-4 w-4" />
                {label}
              </NavLink>
            ))}
            <div className="pt-2 mt-2 border-t border-cream-200 flex flex-col gap-2">
              {user ? (
                <>
                  <Link
                    to="/profile"
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-semibold text-ink"
                  >
                    <UserIcon className="h-4 w-4" /> {user.name}
                  </Link>
                  <Button variant="outline" size="sm" onClick={handleLogout} icon={<LogOut className="h-4 w-4" />}>
                    Sign out
                  </Button>
                </>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Link to="/login" onClick={() => setMobileOpen(false)}>
                    <Button variant="outline" size="sm" className="w-full">
                      Sign in
                    </Button>
                  </Link>
                  <Link to="/register" onClick={() => setMobileOpen(false)}>
                    <Button variant="primary" size="sm" className="w-full">
                      Join free
                    </Button>
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">{children}</main>

      <footer className="border-t border-cream-200 bg-cream-50 mt-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <BrandLogo compact />
            <p className="font-display font-bold text-ink mt-2">ShagunSaathi</p>
            <p className="text-xs text-ink-muted">
              Gifts that matter. Things that live on. · Winter Hacks 2026 Prototype
            </p>
          </div>
          <div className="text-xs text-ink-muted space-y-1 sm:text-right">
            <p>Demo Notice: Financial contributions & OTP deliveries are simulated locally.</p>
            <p>No real payment gateway, SMS, GPS, or paid cloud infrastructure is used.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
