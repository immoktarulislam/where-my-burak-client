'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import {
  AlertTriangle,
  BarChart3,
  BusFront,
  Home,
  LogOut,
  Map,
  MapPinned,
  Route as RouteIcon,
  ShieldCheck,
  Users,
  CalendarClock,
  UserRound,
} from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { roleLabel } from '@/lib/format';
import ThemeToggle from '@/components/ThemeToggle';

const links = [
  { href: '/admin', label: 'Dashboard', icon: BarChart3 },
  { href: '/admin/live-map', label: 'Live Map', icon: Map },
  { href: '/admin/buses', label: 'Buses', icon: BusFront },
  { href: '/admin/drivers', label: 'Drivers', icon: UserRound },
  { href: '/admin/routes', label: 'Routes', icon: RouteIcon },
  { href: '/admin/trips', label: 'Trips', icon: CalendarClock },
  { href: '/admin/users', label: 'Users', icon: Users },
  { href: '/admin/incidents', label: 'Incidents', icon: AlertTriangle },
  { href: '/admin/reports', label: 'Reports', icon: MapPinned },
];

export default function AdminLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { user, loading, logout } = useAuth();

  if (loading) {
    return <div className="center-box"><span className="spinner" /> Checking admin session…</div>;
  }

  if (!user) {
    return (
      <div className="auth-wrap">
        <div className="empty stack" style={{ alignItems: 'center', maxWidth: 420 }}>
          <ShieldCheck size={28} />
          <h2>Operations login required</h2>
          <p>Sign in with a Super Admin or Dispatcher account to open the dashboard.</p>
          <Link href="/login" className="btn btn-primary">Go to login</Link>
          <Link href="/" className="btn btn-ghost btn-sm"><Home size={14} /> Public site</Link>
        </div>
      </div>
    );
  }

  if (user.role !== 'super_admin' && user.role !== 'dispatcher') {
    return (
      <div className="auth-wrap">
        <div className="empty stack" style={{ alignItems: 'center', maxWidth: 420 }}>
          <ShieldCheck size={28} />
          <h2>Permission denied</h2>
          <p>Your account role ({roleLabel(user.role)}) cannot access the operations dashboard. Admin and dispatcher permissions are enforced on the server too.</p>
          <Link href="/" className="btn btn-primary">Back to home</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="container" style={{ paddingTop: 22, paddingBottom: 50 }}>
      <div className="admin-shell">
        <aside className="admin-side">
          <Link href="/admin" className="brand" style={{ padding: '4px 8px 12px', fontSize: '1.05rem' }}>
            <span className="brand-mark" style={{ width: 30, height: 30 }}><BusFront size={17} /></span>
            <span>Smart<span className="brand-accent">Bus</span> Ops</span>
          </Link>
          <div className="admin-side-title">Operations</div>
          <nav className="admin-nav" aria-label="Admin navigation">
            {links.map(({ href, label, icon: Icon }) => {
              const active = href === '/admin' ? pathname === '/admin' : pathname.startsWith(href);
              return (
                <Link key={href} href={href} className={active ? 'active' : ''}>
                  <Icon size={16} /> {label}
                </Link>
              );
            })}
          </nav>
          <div className="divider" />
          <div style={{ padding: '0 8px 10px' }}>
            <div className="small"><strong>{user.name}</strong></div>
            <div className="muted small">{user.email}</div>
            <span className="badge badge-info" style={{ marginTop: 6 }}>{roleLabel(user.role)}</span>
          </div>
          <div className="admin-nav">
            <div className="row-between" style={{ padding: '2px 4px' }}>
              <span className="small muted">Theme</span>
              <ThemeToggle />
            </div>
            <Link href="/"><Home size={16} /> Public site</Link>
            <button type="button" className="btn btn-ghost btn-sm" style={{ justifyContent: 'flex-start' }} onClick={() => void logout()}>
              <LogOut size={15} /> Logout
            </button>
          </div>
        </aside>
        <div className="admin-content">{children}</div>
      </div>
    </div>
  );
}
