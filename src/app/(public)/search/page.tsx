'use client';

import Link from 'next/link';
import { Suspense, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Bus, Clock, LocateFixed, MapPin, Search } from 'lucide-react';
import { api, buildQuery, errorMessage } from '@/lib/api';
import { useLiveTrips } from '@/hooks/useLiveTrips';
import { formatEta, isLocationStale, normalizeId, timeAgo } from '@/lib/format';
import type { BusRoute, LiveTrip, Paginated } from '@/lib/types';

function SearchContent() {
  const params = useSearchParams();
  const initial = params.get('q') || '';
  const [query, setQuery] = useState(initial);
  const [submitted, setSubmitted] = useState(initial);
  const [nearby, setNearby] = useState<{ items: Array<LiveTrip & { distanceMeters: number }>; radius: number } | null>(null);
  const [nearbyError, setNearbyError] = useState('');
  const [locating, setLocating] = useState(false);

  const live = useLiveTrips();
  const search = submitted.trim();
  const routes = useQuery({
    queryKey: ['routes', 'search', search],
    queryFn: () => api<Paginated<BusRoute>>(`/routes${buildQuery({ isActive: true, search, limit: 24 })}`),
  });

  const trips = live.data?.items || [];
  const matchingTrips = useMemo(() => {
    if (!search) return trips;
    const q = search.toLowerCase();
    return trips.filter((t) =>
      [t.bus?.busNumber, t.route?.routeNumber, t.route?.routeName, t.route?.startPoint, t.route?.endPoint]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(q)),
    );
  }, [trips, search]);

  const activeCountByRoute = useMemo(() => {
    const counts = new Map<string, number>();
    for (const trip of trips) {
      const routeId = trip.route?.id || '';
      counts.set(routeId, (counts.get(routeId) || 0) + 1);
    }
    return counts;
  }, [trips]);

  const findNearby = () => {
    setNearbyError('');
    if (!('geolocation' in navigator)) {
      setNearbyError('Geolocation is not supported by this browser.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const data = await api<{ items: Array<LiveTrip & { distanceMeters: number }>; radius: number }>(
            `/tracking/nearby?lat=${position.coords.latitude}&lng=${position.coords.longitude}&radius=5000`,
          );
          setNearby(data);
        } catch (error) {
          setNearbyError(errorMessage(error));
        } finally {
          setLocating(false);
        }
      },
      (error) => {
        setNearbyError(
          error.code === 1
            ? 'Location permission denied. Allow location access to find nearby buses.'
            : 'Unable to get your current location.',
        );
        setLocating(false);
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
    );
  };

  return (
    <section className="page">
      <div className="container stack">
        <div>
          <h1 style={{ fontSize: '2rem' }}>Find your bus</h1>
          <p className="muted">Search by route number, route name or stop, then open a route to see live buses and ETA estimates.</p>
        </div>

        <form
          className="card card-pad"
          onSubmit={(event) => {
            event.preventDefault();
            setSubmitted(query);
          }}
        >
          <div className="row" style={{ gap: 10 }}>
            <div style={{ flex: 1, minWidth: 220, position: 'relative' }}>
              <Search size={17} style={{ position: 'absolute', left: 12, top: 11, color: '#94a3b8' }} />
              <input
                className="input"
                style={{ paddingLeft: 36 }}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="e.g. R1, Airport, Farmgate, Dhanmondi"
                aria-label="Search routes or stops"
              />
            </div>
            <button type="submit" className="btn btn-primary">
              <Search size={16} /> Search
            </button>
            <button type="button" className="btn btn-outline" onClick={findNearby} disabled={locating}>
              <LocateFixed size={16} /> {locating ? 'Locating…' : 'Nearby buses'}
            </button>
          </div>
          {nearbyError && <div className="alert alert-warn" style={{ marginTop: 12 }}>{nearbyError}</div>}
        </form>

        {nearby && (
          <div className="card">
            <div className="card-head">
              <h3>Nearby buses within {nearby.radius / 1000} km</h3>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setNearby(null)}>Clear</button>
            </div>
            <div className="card-body">
              {nearby.items.length === 0 ? (
                <div className="empty">No active buses were found near your location. Try a wider area or check the live map.</div>
              ) : (
                <div className="grid grid-2">
                  {nearby.items.map((trip) => (
                    <Link key={trip.tripId} href={`/tracking/${trip.tripId}`} className="trip-mini">
                      <div className="trip-mini-top">
                        <strong>{trip.bus?.busNumber} · {trip.route?.routeNumber}</strong>
                        <span className="badge badge-info">{Math.round(trip.distanceMeters)} m away</span>
                      </div>
                      <div className="small">{trip.route?.routeName}</div>
                      <div className="meta">
                        <span>{trip.location ? timeAgo(trip.location.recordedAt) : 'No GPS'}</span>
                        {trip.eta && <span>ETA {formatEta(trip.eta.etaMinutes)}</span>}
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        <div>
          <div className="row-between" style={{ marginBottom: 12 }}>
            <h2>Routes {search ? `matching “${search}”` : ''}</h2>
            <span className="muted small">{routes.data?.total ?? 0} result(s)</span>
          </div>
          {routes.isLoading ? (
            <div className="center-box"><span className="spinner" /> Loading routes…</div>
          ) : routes.isError ? (
            <div className="alert alert-error">{errorMessage(routes.error)}</div>
          ) : (routes.data?.items.length || 0) === 0 ? (
            <div className="empty">
              No routes matched “{search}”. Try a route number like <strong>R1</strong> or a stop name like <strong>Airport</strong>.
            </div>
          ) : (
            <div className="grid grid-3">
              {routes.data?.items.map((route) => {
                const id = route._id || route.id || '';
                const liveOnRoute = activeCountByRoute.get(id) || 0;
                return (
                  <Link key={id} href={`/routes/${id}`} className="route-card">
                    <div className="row-between">
                      <span className="route-number">{route.routeNumber}</span>
                      {liveOnRoute > 0 ? (
                        <span className="badge badge-success"><Bus size={11} /> {liveOnRoute} live</span>
                      ) : (
                        <span className="badge badge-muted">No active bus</span>
                      )}
                    </div>
                    <h3>{route.routeName}</h3>
                    <div className="route-ends">
                      <MapPin size={13} /> {route.startPoint} → {route.endPoint}
                    </div>
                    <div className="muted small">{route.stops.length} stops</div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        {matchingTrips.length > 0 && (
          <div>
            <h2 style={{ marginBottom: 12 }}>Active buses {search ? `matching “${search}”` : ''}</h2>
            <div className="grid grid-3">
              {matchingTrips.map((trip) => {
                const stale = !trip.location || isLocationStale(trip.location.recordedAt);
                return (
                  <Link key={trip.tripId} href={`/tracking/${trip.tripId}`} className="route-card">
                    <div className="row-between">
                      <span className="route-number">{trip.route?.routeNumber || '—'}</span>
                      {stale ? <span className="badge badge-warn">Stale</span> : <span className="badge badge-success">Live</span>}
                    </div>
                    <h3>{trip.bus?.busNumber} · {trip.route?.routeName}</h3>
                    <div className="muted small">
                      <Clock size={12} style={{ verticalAlign: '-1px' }} /> {trip.location ? timeAgo(trip.location.recordedAt) : 'No GPS yet'}
                      {trip.eta ? ` · ETA ${formatEta(trip.eta.etaMinutes)}` : ''}
                    </div>
                    <span className="row" style={{ color: 'var(--primary)', fontWeight: 700, fontSize: '0.84rem' }}>
                      View live trip <ArrowRight size={14} />
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="center-box"><span className="spinner" /> Loading search…</div>}>
      <SearchContent />
    </Suspense>
  );
}
