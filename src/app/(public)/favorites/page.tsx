'use client';

import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bus, Heart, MapPin, Trash2 } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import type { FavoriteItem } from '@/lib/types';

export default function FavoritesPage() {
  const { user, loading } = useAuth();
  const queryClient = useQueryClient();
  const favorites = useQuery({
    queryKey: ['favorites'],
    queryFn: () => api<{ items: FavoriteItem[] }>('/favorites'),
    enabled: Boolean(user),
  });

  if (loading) return <div className="center-box"><span className="spinner" /> Loading…</div>;
  if (!user) {
    return (
      <section className="page"><div className="container">
        <div className="empty stack" style={{ alignItems: 'center' }}>
          <Heart size={26} />
          <h2>Sign in to see your favorites</h2>
          <Link href="/login" className="btn btn-primary">Login</Link>
        </div>
      </div></section>
    );
  }

  const remove = async (id: string) => {
    await api(`/favorites/${id}`, { method: 'DELETE' });
    await queryClient.invalidateQueries({ queryKey: ['favorites'] });
  };
  const items = favorites.data?.items || [];

  return (
    <section className="page">
      <div className="container stack">
        <div>
          <h1 style={{ fontSize: '2rem' }}>Favorites</h1>
          <p className="muted">Routes and buses you saved for quick access.</p>
        </div>
        {favorites.isError && <div className="alert alert-error">{errorMessage(favorites.error)}</div>}
        {favorites.isLoading ? (
          <div className="center-box"><span className="spinner" /> Loading favorites…</div>
        ) : items.length === 0 ? (
          <div className="empty">
            No favorites yet. Open a <Link href="/routes">route</Link> and press “Save favorite”.
          </div>
        ) : (
          <div className="grid grid-3">
            {items.map((fav) => (
              <div key={fav._id} className="card card-pad stack" style={{ gap: 8 }}>
                {fav.routeId ? (
                  <>
                    <div className="row-between">
                      <span className="route-number">{fav.routeId.routeNumber}</span>
                      <span className="badge badge-info"><MapPin size={11} /> Route</span>
                    </div>
                    <h3>{fav.routeId.routeName}</h3>
                    <div className="muted small">{fav.routeId.startPoint} → {fav.routeId.endPoint}</div>
                    <div className="row" style={{ marginTop: 4 }}>
                      <Link href={`/routes/${fav.routeId._id}`} className="btn btn-primary btn-sm">View route</Link>
                      <button type="button" className="btn btn-danger btn-sm" onClick={() => void remove(fav._id)}>
                        <Trash2 size={13} /> Remove
                      </button>
                    </div>
                  </>
                ) : fav.busId ? (
                  <>
                    <div className="row-between">
                      <span className="route-number">{fav.busId.busNumber}</span>
                      <span className="badge badge-info"><Bus size={11} /> Bus</span>
                    </div>
                    <h3>{fav.busId.busType} · {fav.busId.capacity} seats</h3>
                    <div className="muted small mono">{fav.busId.registrationNumber}</div>
                    <div className="row" style={{ marginTop: 4 }}>
                      <Link href={`/search?q=${encodeURIComponent(fav.busId.busNumber)}`} className="btn btn-primary btn-sm">Find live bus</Link>
                      <button type="button" className="btn btn-danger btn-sm" onClick={() => void remove(fav._id)}>
                        <Trash2 size={13} /> Remove
                      </button>
                    </div>
                  </>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
