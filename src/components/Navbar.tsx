'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Bell,
  BusFront,
  Heart,
  LayoutDashboard,
  LogIn,
  LogOut,
  MapPin,
  Menu,
  Search,
  ShieldCheck,
  UserPlus,
  UserRound,
  X,
} from 'lucide-react';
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
  const [menuOpen, setMenuOpen] = useState(false);

  const notifications = useQuery({
    queryKey: ['notifications', 'unread', user?.id],
    queryFn: () => api<{ items: unknown[]; unreadCount: number }>('/notifications?limit=1'),
    enabled: Boolean(user),
    refetchInterval: 60_000,
  });

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  const unread = notifications.data?.unreadCount || 0;
  const isOps = user && (user.role === 'super_admin' || user.role === 'dispatcher');
  const active = (href: string) => (href === '/' ? pathname === '/' : pathname.startsWith(href));

  const doLogout = () => {
    setMenuOpen(false);
    void logout();
  };

  const navLinks = (
    <>
      {publicLinks.map(({ href, label, icon: Icon }) => (
        <Link key={href} href={href} className={`nav-link ${active(href) ? 'active' : ''}`} onClick={() => setMenuOpen(false)}>
          <Icon size={15} />
          {label}
        </Link>
      ))}
      {isOps && (
        <Link href="/admin" className={`nav-link ${pathname.startsWith('/admin') ? 'active' : ''}`} onClick={() => setMenuOpen(false)}>
          <ShieldCheck size={15} />
          Admin
        </Link>
      )}
      {user?.role === 'driver' && (
        <Link href="/driver" className={`nav-link ${pathname.startsWith('/driver') ? 'active' : ''}`} onClick={() => setMenuOpen(false)}>
          <LayoutDashboard size={15} />
          Driver
        </Link>
      )}
    </>
  );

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
          {navLinks}
        </nav>
        <div className="nav-actions">
          <ThemeToggle />
          {user && (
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
              <button type="button" className="btn btn-ghost btn-sm nav-logout" onClick={doLogout}>
                <LogOut size={14} />
                Logout
              </button>
            </>
          )}
          {!user && (
            <div className="nav-auth">
              <Link href="/login" className="btn btn-ghost btn-sm">
                Login
              </Link>
              <Link href="/register" className="btn btn-primary btn-sm">
                Sign up
              </Link>
            </div>
          )}
          <button
            type="button"
            className="icon-btn nav-toggle"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
            aria-controls="mobile-navigation"
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <div className="mobile-nav" id="mobile-navigation">
          <div className="container">
            <nav className="mobile-nav-links" aria-label="Mobile navigation">
              {navLinks}
            </nav>
            <div className="divider" />
            {user ? (
              <div className="mobile-account">
                <div className="mobile-account-user">
                  <UserRound size={16} />
                  <div>
                    <strong>{user.name}</strong>
                    <div className="muted small">{user.email}</div>
                  </div>
                  <span className="nav-role">{roleLabel(user.role)}</span>
                </div>
                <div className="mobile-account-actions">
                  <Link href="/favorites" className="btn btn-outline btn-sm" onClick={() => setMenuOpen(false)}>
                    <Heart size={15} /> Favorites
                  </Link>
                  <Link href="/notifications" className="btn btn-outline btn-sm" onClick={() => setMenuOpen(false)}>
                    <Bell size={15} /> Notifications{unread > 0 ? ` (${unread > 9 ? '9+' : unread})` : ''}
                  </Link>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={doLogout}>
                    <LogOut size={15} /> Logout
                  </button>
                </div>
              </div>
            ) : (
              <div className="mobile-account-actions">
                <Link href="/login" className="btn btn-outline btn-sm" onClick={() => setMenuOpen(false)}>
                  <LogIn size={15} /> Login
                </Link>
                <Link href="/register" className="btn btn-primary btn-sm" onClick={() => setMenuOpen(false)}>
                  <UserPlus size={15} /> Sign up
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
