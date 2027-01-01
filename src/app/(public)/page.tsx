'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Clock, MapPinned, Radio, Route as RouteIcon, Search, ShieldCheck, WifiOff } from 'lucide-react';
import { MapViewClient } from '@/components/MapViewClient';
import StatusBadge from '@/components/StatusBadge';
import { api } from '@/lib/api';
import { useLiveTrips } from '@/hooks/useLiveTrips';
import { coordsToLatLng, formatEta, isLocationStale, timeAgo } from '@/lib/format';
import type { Paginated, BusRoute } from '@/lib/types';

export default function HomePage() {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const live = useLiveTrips();
  const routes = useQuery({
    queryKey: ['routes', 'home-count'],
    queryFn: () => api<Paginated<BusRoute>>('/routes?isActive=true&limit=100'),
  });

  const trips = live.data?.items || [];
  const withLocation = trips.filter((t) => t.location);
  const online = withLocation.filter((t) => !isLocationStale(t.location?.recordedAt));
  const stale = withLocation.filter((t) => isLocationStale(t.location?.recordedAt));

  const markers = withLocation.map((trip) => {
    const pos = coordsToLatLng(trip.location?.location.coordinates);
    if (!pos) return null;
    return {
      id: trip.tripId,
      lat: pos[0],
      lng: pos[1],
      label: trip.bus?.busNumber || 'Bus',
      kind: 'bus' as const,
      stale: isLocationStale(trip.location?.recordedAt),
      popup: (
        <div>
          <strong>{trip.bus?.busNumber}</strong>
          <div>{trip.route?.routeNumber} · {trip.route?.routeName}</div>
          <div className="muted small">Last update: {timeAgo(trip.location?.recordedAt)}</div>
          <div style={{ marginTop: 5 }}>
            <Link href={`/tracking/${trip.tripId}`}>Track this bus →</Link>
          </div>
        </div>
      ),
    };
  }).filter(Boolean) as Array<{ id: string; lat: number; lng: number; label: string; kind: 'bus'; stale: boolean; popup: React.ReactNode }>;

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    router.push(query.trim() ? `/search?q=${encodeURIComponent(query.trim())}` : '/search');
  };

  return (
    <>
      <section className="hero">
        <div className="container hero-grid">
          <div>
            <span className="eyebrow">
              <Radio size={13} /> Live public transport tracking
            </span>
            <h1>Know where your bus is, before you leave.</h1>
            <p>
              Search Kolkata and Howrah routes, follow active buses on the map and check estimated arrival times. SmartBus keeps passengers,
              drivers and dispatchers on the same page.
            </p>
            <form className="hero-search" onSubmit={submit}>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search route number, name or stop…"
                aria-label="Search routes"
              />
              <button type="submit" className="btn btn-white btn-lg">
                <Search size={17} /> Search
              </button>
            </form>
            <div className="row" style={{ marginTop: 18 }}>
              <Link href="/live" className="btn btn-white">
                Open live map <ArrowRight size={16} />
              </Link>
              <Link href="/routes" className="btn btn-ghost" style={{ color: '#fff', border: '1px solid rgba(255,255,255,.25)' }}>
                Browse routes
              </Link>
            </div>
          </div>
          <div className="hero-quick">
            <div className="hero-stat">
              <strong>{live.isLoading ? '…' : trips.length}</strong>
              <span>Active buses</span>
            </div>
            <div className="hero-stat">
              <strong>{online.length}</strong>
              <span>Reporting online</span>
            </div>
            <div className="hero-stat">
              <strong>{stale.length}</strong>
              <span>Signal stale / offline</span>
            </div>
            <div className="hero-stat">
              <strong>{routes.data?.total ?? '…'}</strong>
              <span>Published routes</span>
            </div>
          </div>
        </div>
      </section>

      <section className="page">
        <div className="container stack">
          {live.isError && (
            <div className="alert alert-error">
              Unable to load live trips. Make sure the SmartBus API is running on <strong>http://localhost:5000</strong>.
            </div>
          )}

          <div className="split">
            <div className="card">
              <div className="card-head">
                <div>
                  <h2>Live network</h2>
                  <p className="muted small">Bus positions refresh live when you are signed in, otherwise every 15 seconds.</p>
                </div>
                <Link href="/live" className="btn btn-outline btn-sm">
                  Full map
                </Link>
              </div>
              <div style={{ padding: 12 }}>
                <MapViewClient height={430} markers={markers} fitToMarkers fitKey={`home-${markers.length > 0 ? 'live' : 'empty'}`} />
              </div>
            </div>

            <div className="card">
              <div className="card-head">
                <h3 className="sidebar-title-icon">
                  <Radio size={17} /> Active trips
                </h3>
                <span className="badge badge-muted">{trips.length}</span>
              </div>
              <div className="card-body">
                {live.isLoading ? (
                  <div className="center-box">
                    <span className="spinner" /> Loading live buses…
                  </div>
                ) : trips.length === 0 ? (
                  <div className="empty">No active trips right now. Check back soon or browse routes.</div>
                ) : (
                  <div className="map-side-list">
                    {trips.map((trip) => {
                      const staleRow = !trip.location || isLocationStale(trip.location.recordedAt);
                      return (
                        <Link key={trip.tripId} href={`/tracking/${trip.tripId}`} className="trip-mini">
                          <div className="trip-mini-top">
                            <strong>
                              <span className="route-number" style={{ marginRight: 7 }}>{trip.route?.routeNumber || '—'}</span>
                              {trip.bus?.busNumber}
                            </strong>
                            {staleRow ? (
                              <span className="badge badge-warn"><WifiOff size={11} /> Stale</span>
                            ) : (
                              <StatusBadge status="live" label="Live" />
                            )}
                          </div>
                          <div className="small">{trip.route?.routeName}</div>
                          <div className="meta">
                            <span><Clock size={12} style={{ verticalAlign: '-1px' }} /> {trip.location ? timeAgo(trip.location.recordedAt) : 'No GPS yet'}</span>
                            {trip.eta && <span>ETA {formatEta(trip.eta.etaMinutes)}</span>}
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-3">
            <div className="card card-pad">
              <div className="stat-icon" style={{ width: 40, height: 40, borderRadius: 10, background: 'var(--primary-soft)', color: 'var(--primary-dark)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
                <MapPinned size={20} />
              </div>
              <h3>Follow buses live</h3>
              <p className="muted small" style={{ marginTop: 6 }}>
                Validated GPS updates appear on the map as they arrive. A clear last-seen state tells you when a bus signal stops.
              </p>
            </div>
            <div className="card card-pad">
              <div style={{ width: 40, height: 40, borderRadius: 10, background: 'var(--accent-soft)', color: 'var(--warn)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
                <RouteIcon size={20} />
              </div>
              <h3>Stops &amp; ETA estimates</h3>
              <p className="muted small" style={{ marginTop: 6 }}>
                See every stop in order with an estimated arrival time calculated from remaining route distance and bus speed.
              </p>
            </div>
            <div className="card card-pad">
              <div style={{ width: 40, height: 40, borderRadius: 10, background: 'var(--info-soft)', color: 'var(--info)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
                <ShieldCheck size={20} />
              </div>
              <h3>Built for operators</h3>
              <p className="muted small" style={{ marginTop: 6 }}>
                Admins and dispatchers manage buses, drivers, routes and trips, with server-side role checks and audit logs.
              </p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
