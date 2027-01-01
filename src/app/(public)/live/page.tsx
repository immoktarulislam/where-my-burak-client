'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Clock, LocateFixed, Radio, WifiOff } from 'lucide-react';
import { MapViewClient } from '@/components/MapViewClient';
import StatusBadge from '@/components/StatusBadge';
import { useLiveTrips } from '@/hooks/useLiveTrips';
import { coordsToLatLng, formatEta, isLocationStale, timeAgo } from '@/lib/format';

export default function LivePage() {
  const live = useLiveTrips();
  const [selected, setSelected] = useState<string | null>(null);
  const trips = live.data?.items || [];
  const selectedTrip = trips.find((t) => t.tripId === selected) || null;

  const markers = useMemo(
    () =>
      trips
        .map((trip) => {
          const pos = coordsToLatLng(trip.location?.location.coordinates);
          if (!pos) return null;
          const stale = isLocationStale(trip.location?.recordedAt);
          return {
            id: trip.tripId,
            lat: pos[0],
            lng: pos[1],
            label: trip.bus?.busNumber || 'Bus',
            kind: trip.tripId === selected ? ('selected' as const) : ('bus' as const),
            stale,
            popup: (
              <div>
                <strong>{trip.bus?.busNumber}</strong>
                <div>{trip.route?.routeNumber} · {trip.route?.routeName}</div>
                <div className="muted small">{stale ? 'Last seen' : 'Updated'} {timeAgo(trip.location?.recordedAt)}</div>
                <div style={{ marginTop: 5 }}>
                  <Link href={`/tracking/${trip.tripId}`}>Track this bus →</Link>
                </div>
              </div>
            ),
          };
        })
        .filter(Boolean) as Array<{ id: string; lat: number; lng: number; label: string; kind: 'bus' | 'selected'; stale: boolean; popup: React.ReactNode }>,
    [trips, selected],
  );

  const selectedCoords = coordsToLatLng(selectedTrip?.location?.location.coordinates);
  const online = trips.filter((t) => t.location && !isLocationStale(t.location.recordedAt)).length;
  const staleCount = trips.filter((t) => !t.location || isLocationStale(t.location.recordedAt)).length;

  return (
    <section className="page">
      <div className="container stack">
        <div className="page-head" style={{ marginBottom: 0 }}>
          <div>
            <h1 style={{ fontSize: '2rem' }}>Live bus map</h1>
            <p>All active trips on the Kolkata and Howrah network. Estimated arrival times are marked as estimates.</p>
          </div>
          <div className="row">
            <span className="badge badge-success"><Radio size={11} /> {online} online</span>
            <span className="badge badge-warn"><WifiOff size={11} /> {staleCount} stale / no signal</span>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => void live.refetch()}>
              <LocateFixed size={14} /> Refresh
            </button>
          </div>
        </div>

        {live.isError && (
          <div className="alert alert-error">Failed to load active trips. Is the API server running on localhost:5000?</div>
        )}

        <div className="split">
          <div className="card" style={{ overflow: 'hidden' }}>
            <MapViewClient
              height="calc(100vh - 230px)"
              markers={markers}
              center={selectedCoords ?? [22.5726, 88.3639]}
              zoom={selectedTrip ? 14 : 12}
              fitToMarkers={!selectedTrip && markers.length > 0}
              fitKey={`live-${markers.length > 0 ? 'ready' : 'empty'}`}
            />
          </div>
          <div className="card">
            <div className="card-head">
              <h3 className="sidebar-title-icon"><Radio size={17} /> Active buses</h3>
              <span className="badge badge-muted">{trips.length}</span>
            </div>
            <div className="card-body">
              {live.isLoading ? (
                <div className="center-box"><span className="spinner" /> Loading…</div>
              ) : trips.length === 0 ? (
                <div className="empty">No buses are currently active. Try the routes page to explore the network.</div>
              ) : (
                <div className="map-side-list">
                  {trips.map((trip) => {
                    const stale = !trip.location || isLocationStale(trip.location.recordedAt);
                    return (
                      <button
                        key={trip.tripId}
                        type="button"
                        className={`trip-mini ${selected === trip.tripId ? 'selected' : ''}`}
                        onClick={() => setSelected(selected === trip.tripId ? null : trip.tripId)}
                      >
                        <div className="trip-mini-top">
                          <strong>
                            <span className="route-number" style={{ marginRight: 7 }}>{trip.route?.routeNumber || '—'}</span>
                            {trip.bus?.busNumber}
                          </strong>
                          {stale ? <span className="badge badge-warn"><WifiOff size={11} /> Stale</span> : <StatusBadge status="live" label="Live" />}
                        </div>
                        <div className="small">{trip.route?.routeName}</div>
                        <div className="meta">
                          <span><Clock size={12} style={{ verticalAlign: '-1px' }} /> {trip.location ? timeAgo(trip.location.recordedAt) : 'No GPS yet'}</span>
                          {trip.eta && <span>ETA {formatEta(trip.eta.etaMinutes)} {trip.eta.nextStopName ? `→ ${trip.eta.nextStopName}` : ''}</span>}
                        </div>
                        {selected === trip.tripId && (
                          <div style={{ marginTop: 8 }}>
                            <Link href={`/tracking/${trip.tripId}`} className="btn btn-primary btn-sm" onClick={(e) => e.stopPropagation()}>
                              Open trip details
                            </Link>
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
