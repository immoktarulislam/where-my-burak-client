'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Bell, BusFront, Heart, LayoutDashboard, LogOut, MapPin, Search, ShieldCheck, UserRound } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { api } from '@/lib/api';
import { roleLabel } from '@/lib/format';
import ThemeToggle from '@/components/ThemeToggle';

const publicLinks = [
  { href: '/', label: 'Home', icon: BusFront },
  { href: '/search', label: 'Search', icon: Search },
  { href: '/routes', label: 'Routes', icon: MapPin },
  { href: '/live', label: 'Live Map', icon: MapPin },
];

export default function Navbar() {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const notifications = useQuery({
    queryKey: ['notifications', 'unread', user?.id],
    queryFn: () => api<{ items: unknown[]; unreadCount: number }>('/notifications?limit=1'),
    enabled: Boolean(user),
    refetchInterval: 60_000,
  });

  const unread = notifications.data?.unreadCount || 0;
  const isOps = user && (user.role === 'super_admin' || user.role === 'dispatcher');
  const active = (href: string) => (href === '/' ? pathname === '/' : pathname.startsWith(href));

  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <Link href="/" className="brand">
          <span className="brand-mark">
            <BusFront size={20} />
          </span>
          <span>
            Smart<span className="brand-accent">Bus</span>
          </span>
        </Link>
        <nav className="nav-links" aria-label="Main navigation">
          {publicLinks.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className={`nav-link ${active(href) ? 'active' : ''}`}>
              <Icon size={15} />
              {label}
            </Link>
          ))}
          {isOps && (
            <Link href="/admin" className={`nav-link ${pathname.startsWith('/admin') ? 'active' : ''}`}>
              <ShieldCheck size={15} />
              Admin
            </Link>
          )}
          {user?.role === 'driver' && (
            <Link href="/driver" className={`nav-link ${pathname.startsWith('/driver') ? 'active' : ''}`}>
              <LayoutDashboard size={15} />
              Driver
            </Link>
          )}
        </nav>
        <div className="nav-actions">
          <ThemeToggle />
          {user ? (
            <>
              <Link href="/favorites" className="icon-btn" title="Favorites" aria-label="Favorites">
                <Heart size={17} />
              </Link>
              <Link href="/notifications" className="icon-btn bell-btn" title="Notifications" aria-label="Notifications">
                <Bell size={17} />
                {unread > 0 && <span className="bell-count">{unread > 9 ? '9+' : unread}</span>}
              </Link>
              <span className="nav-user" title={user.email}>
                <UserRound size={14} />
                <span className="nav-user-name">{user.name}</span>
                <span className="nav-role">{roleLabel(user.role)}</span>
              </span>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => void logout()}>
                <LogOut size={14} />
                Logout
              </button>
            </>
          ) : (
            <>
              <Link href="/login" className="btn btn-ghost btn-sm">
                Login
              </Link>
              <Link href="/register" className="btn btn-primary btn-sm">
                Sign up
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
