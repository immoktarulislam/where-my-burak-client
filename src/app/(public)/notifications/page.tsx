'use client';

import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { formatDateTime } from '@/lib/format';
import type { NotificationItem, Paginated } from '@/lib/types';

export default function NotificationsPage() {
  const { user, loading } = useAuth();
  const queryClient = useQueryClient();
  const notifications = useQuery({
    queryKey: ['notifications', 'list', user?.id],
    queryFn: () => api<Paginated<NotificationItem> & { unreadCount: number }>('/notifications?limit=50'),
    enabled: Boolean(user),
  });

  if (loading) return <div className="center-box"><span className="spinner" /> Loading…</div>;
  if (!user) {
    return (
      <section className="page"><div className="container">
        <div className="empty stack" style={{ alignItems: 'center' }}>
          <Bell size={26} />
          <h2>Sign in to see notifications</h2>
          <Link href="/login" className="btn btn-primary">Login</Link>
        </div>
      </div></section>
    );
  }

  const markRead = async (id: string) => {
    await api(`/notifications/${id}/read`, { method: 'PATCH' });
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['notifications'] }),
    ]);
  };
  const readAll = async () => {
    await api('/notifications/read-all', { method: 'PATCH' });
    await queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const items = notifications.data?.items || [];
  const unread = notifications.data?.unreadCount || 0;

  return (
    <section className="page">
      <div className="container stack">
        <div className="page-head" style={{ marginBottom: 0 }}>
          <div>
            <h1 style={{ fontSize: '2rem' }}>Notifications</h1>
            <p>{unread} unread notification{unread === 1 ? '' : 's'}</p>
          </div>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => void readAll()} disabled={unread === 0}>
            <CheckCheck size={15} /> Mark all read
          </button>
        </div>
        {notifications.isError && <div className="alert alert-error">{errorMessage(notifications.error)}</div>}
        {notifications.isLoading ? (
          <div className="center-box"><span className="spinner" /> Loading notifications…</div>
        ) : items.length === 0 ? (
          <div className="empty">You have no notifications yet.</div>
        ) : (
          <div className="card">
            {items.map((item, index) => (
              <div
                key={item._id}
                className="row-between"
                style={{ padding: '14px 18px', borderBottom: index === items.length - 1 ? 0 : '1px solid var(--line)', alignItems: 'flex-start' }}
              >
                <div className="row" style={{ alignItems: 'flex-start', flexWrap: 'nowrap' }}>
                  <span className={`pulse-dot ${item.isRead ? '' : 'on'}`} style={{ marginTop: 6 }} />
                  <div>
                    <strong>{item.title}</strong>
                    <div className="small">{item.message}</div>
                    <div className="muted small" style={{ marginTop: 3 }}>{formatDateTime(item.createdAt)} · {item.type}</div>
                  </div>
                </div>
                {!item.isRead && (
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => void markRead(item._id)}>
                    Mark read
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
