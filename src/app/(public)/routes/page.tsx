'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bus, MapPin, Search } from 'lucide-react';
import { api, buildQuery, errorMessage } from '@/lib/api';
import { useLiveTrips } from '@/hooks/useLiveTrips';
import type { BusRoute, Paginated } from '@/lib/types';

export default function RoutesPage() {
  const [query, setQuery] = useState('');
  const [term, setTerm] = useState('');
  const live = useLiveTrips();
  const routes = useQuery({
    queryKey: ['routes', 'all', term],
    queryFn: () => api<Paginated<BusRoute>>(`/routes${buildQuery({ isActive: true, search: term, limit: 60 })}`),
  });
  const activeByRoute = new Map<string, number>();
  for (const trip of live.data?.items || []) {
    const id = trip.route?.id || '';
    activeByRoute.set(id, (activeByRoute.get(id) || 0) + 1);
  }

  return (
    <section className="page">
      <div className="container stack">
        <div className="page-head" style={{ marginBottom: 0 }}>
          <div>
            <h1 style={{ fontSize: '2rem' }}>Bus routes</h1>
            <p>Browse the pilot network, inspect stops and see which routes have buses on the road.</p>
          </div>
        </div>
        <form
          className="filters"
          style={{ marginBottom: 0 }}
          onSubmit={(e) => {
            e.preventDefault();
            setTerm(query);
          }}
        >
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter by route number, name or stop…" aria-label="Filter routes" />
          <button type="submit" className="btn btn-primary btn-sm"><Search size={14} /> Filter</button>
          {term && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setTerm(''); setQuery(''); }}>
              Clear
            </button>
          )}
        </form>

        {routes.isLoading ? (
          <div className="center-box"><span className="spinner" /> Loading routes…</div>
        ) : routes.isError ? (
          <div className="alert alert-error">{errorMessage(routes.error)}</div>
        ) : (routes.data?.items.length || 0) === 0 ? (
          <div className="empty">No publicly active routes match your filter.</div>
        ) : (
          <div className="grid grid-3">
            {routes.data?.items.map((route) => {
              const id = route._id || route.id || '';
              const count = activeByRoute.get(id) || 0;
              return (
                <Link key={id} href={`/routes/${id}`} className="route-card">
                  <div className="row-between">
                    <span className="route-number">{route.routeNumber}</span>
                    {count > 0 ? <span className="badge badge-success"><Bus size={11} /> {count} on road</span> : <span className="badge badge-muted">Idle</span>}
                  </div>
                  <h3>{route.routeName}</h3>
                  <div className="route-ends"><MapPin size={13} /> {route.startPoint} → {route.endPoint}</div>
                  <div className="pill-list">
                    {route.stops.slice(0, 4).map((stop) => (
                      <span key={stop.sequence} className="pill">{stop.name}</span>
                    ))}
                    {route.stops.length > 4 && <span className="pill">+{route.stops.length - 4} more</span>}
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
