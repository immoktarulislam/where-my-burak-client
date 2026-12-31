'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bus, Clock, Heart, MapPin } from 'lucide-react';
import { MapViewClient } from '@/components/MapViewClient';
import StatusBadge from '@/components/StatusBadge';
import { api, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useLiveTrips } from '@/hooks/useLiveTrips';
import { coordsToLatLng, formatEta, formatTime, isLocationStale, routePolylineLatLng, timeAgo } from '@/lib/format';
import type { BusRoute, FavoriteItem, LiveTrip } from '@/lib/types';

export default function RouteDetailPage() {
  const params = useParams<{ routeId: string }>();
  const routeId = String(params.routeId);
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [favoriteBusy, setFavoriteBusy] = useState(false);
  const [favError, setFavError] = useState('');

  const routeQuery = useQuery({
    queryKey: ['route', routeId],
    queryFn: () => api<BusRoute>(`/routes/${routeId}`),
  });
  const live = useLiveTrips();
  const favorites = useQuery({
    queryKey: ['favorites'],
    queryFn: () => api<{ items: FavoriteItem[] }>('/favorites'),
    enabled: Boolean(user),
  });

  const route = routeQuery.data;
  const trips = useMemo(
    () => (live.data?.items || []).filter((t) => t.route?.id === routeId),
    [live.data, routeId],
  );
  const existingFavorite = favorites.data?.items.find((f) => (f.routeId?._id || f.routeId?.id) === routeId);

  const toggleFavorite = async () => {
    if (!user) return;
    setFavError('');
    setFavoriteBusy(true);
    try {
      if (existingFavorite) await api(`/favorites/${existingFavorite._id}`, { method: 'DELETE' });
      else await api('/favorites', { method: 'POST', body: { routeId } });
      await queryClient.invalidateQueries({ queryKey: ['favorites'] });
    } catch (error) {
      setFavError(errorMessage(error));
    } finally {
      setFavoriteBusy(false);
    }
  };

  const markers = useMemo(() => {
    const list: Array<{ id: string; lat: number; lng: number; label: string; kind: 'stop' | 'bus' | 'selected'; stale?: boolean; popup?: React.ReactNode }> = [];
    for (const stop of route?.stops || []) {
      const pos = coordsToLatLng(stop.location.coordinates);
      if (pos) list.push({ id: `stop-${stop.sequence}`, lat: pos[0], lng: pos[1], label: stop.name, kind: 'stop', popup: <strong>{stop.sequence}. {stop.name}</strong> });
    }
    for (const trip of trips as LiveTrip[]) {
      const pos = coordsToLatLng(trip.location?.location.coordinates);
      if (!pos) continue;
      list.push({
        id: trip.tripId,
        lat: pos[0],
        lng: pos[1],
        label: trip.bus?.busNumber || 'Bus',
        kind: 'bus',
        stale: isLocationStale(trip.location?.recordedAt),
        popup: (
          <div>
            <strong>{trip.bus?.busNumber}</strong>
            <div className="muted small">{trip.location ? timeAgo(trip.location.recordedAt) : 'No GPS'}</div>
            <Link href={`/tracking/${trip.tripId}`}>Track live →</Link>
          </div>
        ),
      });
    }
    return list;
  }, [route, trips]);

  if (routeQuery.isLoading) return <div className="center-box"><span className="spinner" /> Loading route…</div>;
  if (routeQuery.isError) {
    return (
      <section className="page"><div className="container"><div className="alert alert-error">{errorMessage(routeQuery.error)}</div></div></section>
    );
  }
  if (!route) return null;

  const sortedStops = [...route.stops].sort((a, b) => a.sequence - b.sequence);
  return (
    <section className="page">
      <div className="container stack">
        <div className="row small">
          <Link href="/routes">← All routes</Link>
        </div>
        <div className="page-head" style={{ marginBottom: 0 }}>
          <div>
            <div className="row" style={{ marginBottom: 8 }}>
              <span className="route-number" style={{ height: 32, fontSize: '0.95rem' }}>{route.routeNumber}</span>
              {route.isActive ? <StatusBadge status="active" label="Published" /> : <StatusBadge status="inactive" />}
            </div>
            <h1 style={{ fontSize: '2rem' }}>{route.routeName}</h1>
            <p><MapPin size={14} style={{ verticalAlign: '-2px' }} /> {route.startPoint} → {route.endPoint} · {sortedStops.length} stops</p>
          </div>
          {user ? (
            <button
              type="button"
              className={`btn ${existingFavorite ? 'btn-danger' : 'btn-outline'}`}
              onClick={() => void toggleFavorite()}
              disabled={favoriteBusy}
            >
              <Heart size={16} fill={existingFavorite ? 'currentColor' : 'none'} />
              {existingFavorite ? 'Remove favorite' : 'Save favorite'}
            </button>
          ) : (
            <Link href="/login" className="btn btn-outline"><Heart size={16} /> Login to save</Link>
          )}
        </div>
        {favError && <div className="alert alert-error">{favError}</div>}

        <div className="split">
          <div className="card">
            <div style={{ padding: 12 }}>
              <MapViewClient
                height={440}
                markers={markers}
                polyline={routePolylineLatLng(route)}
                fitToMarkers
                fitKey={`route-${routeId}`}
              />
            </div>
          </div>
          <div className="stack">
            <div className="card">
              <div className="card-head">
                <h3 className="sidebar-title-icon"><Bus size={17} /> Buses on this route</h3>
                <span className="badge badge-muted">{trips.length}</span>
              </div>
              <div className="card-body">
                {trips.length === 0 ? (
                  <div className="empty">
                    No active buses on this route right now. <Link href="/live">See all active buses</Link>.
                  </div>
                ) : (
                  <div className="stack" style={{ gap: 10 }}>
                    {trips.map((trip) => (
                      <Link key={trip.tripId} href={`/tracking/${trip.tripId}`} className="trip-mini">
                        <div className="trip-mini-top">
                          <strong>{trip.bus?.busNumber}</strong>
                          {trip.location && !isLocationStale(trip.location.recordedAt) ? <StatusBadge status="live" label="Live" /> : <span className="badge badge-warn">Stale</span>}
                        </div>
                        <div className="meta">
                          <span><Clock size={12} style={{ verticalAlign: '-1px' }} /> {trip.location ? timeAgo(trip.location.recordedAt) : 'No GPS yet'}</span>
                          {trip.eta && <span>ETA {formatEta(trip.eta.etaMinutes)}</span>}
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
            <div className="card">
              <div className="card-head"><h3>Stops in order</h3></div>
              <div className="card-body">
                <ol className="timeline">
                  {sortedStops.map((stop, index) => (
                    <li key={stop.sequence}>
                      <div className="stop-name">{index + 1}. {stop.name}</div>
                      <div className="stop-meta mono">{stop.location.coordinates[1].toFixed(4)}, {stop.location.coordinates[0].toFixed(4)}</div>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
