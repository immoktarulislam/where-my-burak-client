'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { MapPin, Radio, RefreshCw, UserRound, WifiOff } from 'lucide-react';
import { MapViewClient } from '@/components/MapViewClient';
import StatusBadge from '@/components/StatusBadge';
import { api, errorMessage, getToken } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { getSocket } from '@/lib/socket';
import { coordsToLatLng, formatEta, formatTime, isLocationStale, timeAgo } from '@/lib/format';
import type { Bus, LiveTrip, LocationUpdatePayload } from '@/lib/types';

interface FleetData {
  items: LiveTrip[];
  buses: Bus[];
  summary: { active: number; online: number; stale: number };
  generatedAt: string;
}

export default function AdminLiveMapPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<string | null>(null);
  const [socketState, setSocketState] = useState<'live' | 'offline'>('offline');

  const fleet = useQuery({
    queryKey: ['admin-fleet'],
    queryFn: () => api<FleetData>('/admin/fleet'),
    refetchInterval: 20_000,
  });

  useEffect(() => {
    if (!user) return;
    const token = getToken();
    if (!token) return;
    const socket = getSocket(token);
    const onConnect = () => setSocketState('live');
    const onOffline = () => setSocketState('offline');
    const onLocation = (payload: LocationUpdatePayload) => {
      let known = false;
      queryClient.setQueryData<FleetData>(['admin-fleet'], (old) => {
        if (!old) return old;
        known = old.items.some((item) => item.tripId === payload.tripId);
        if (!known) return old;
        return {
          ...old,
          items: old.items.map((item) =>
            item.tripId === payload.tripId
              ? {
                  ...item,
                  location: {
                    tripId: payload.tripId,
                    busId: payload.busId,
                    location: payload.location,
                    speed: payload.speed,
                    heading: payload.heading,
                    accuracy: payload.accuracy,
                    recordedAt: payload.recordedAt,
                    updatedAt: payload.updatedAt,
                  },
                  stale: false,
                  ageSeconds: 0,
                  eta: payload.eta,
                }
              : item,
          ),
        };
      });
      if (!known) void queryClient.invalidateQueries({ queryKey: ['admin-fleet'] });
    };
    const refreshFleet = () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-fleet'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
    };
    const refreshIncidents = () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-incidents'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
    };

    if (socket.connected) onConnect();
    socket.on('connect', onConnect);
    socket.on('disconnect', onOffline);
    socket.on('connect_error', onOffline);
    socket.on('fleet:location', onLocation);
    socket.on('trip:started', refreshFleet);
    socket.on('trip:ended', refreshFleet);
    socket.on('incident:new', refreshIncidents);

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onOffline);
      socket.off('connect_error', onOffline);
      socket.off('fleet:location', onLocation);
      socket.off('trip:started', refreshFleet);
      socket.off('trip:ended', refreshFleet);
      socket.off('incident:new', refreshIncidents);
    };
  }, [user, queryClient]);

  const items = fleet.data?.items || [];
  const selectedTrip = items.find((t) => t.tripId === selected) || null;

  const markers = useMemo(
    () =>
      items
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
                <strong>{trip.bus?.busNumber} · {trip.route?.routeNumber}</strong>
                <div>{trip.route?.routeName}</div>
                <div className="muted small">Driver: {trip.driver?.name || '—'}</div>
                <div className="muted small">{stale ? 'Last seen' : 'Updated'} {timeAgo(trip.location?.recordedAt)}</div>
                <Link href={`/tracking/${trip.tripId}`}>Open trip page →</Link>
              </div>
            ),
          };
        })
        .filter(Boolean) as Array<{ id: string; lat: number; lng: number; label: string; kind: 'bus' | 'selected'; stale: boolean; popup: React.ReactNode }>,
    [items, selected],
  );

  const selectedCoords = coordsToLatLng(selectedTrip?.location?.location.coordinates);
  const onlineCount = items.filter((t) => t.location && !isLocationStale(t.location.recordedAt)).length;
  const staleCount = items.length - onlineCount;

  return (
    <div className="stack">
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <h1 style={{ fontSize: '1.7rem' }}>Live fleet map</h1>
          <p>Every active trip with its assigned driver and last validated GPS update.</p>
        </div>
        <div className="row">
          <span className={`badge ${socketState === 'live' ? 'badge-success' : 'badge-warn'}`}>
            <Radio size={11} /> Socket {socketState === 'live' ? 'live' : 'offline'}
          </span>
          <span className="badge badge-success"><MapPin size={11} /> {onlineCount} online</span>
          <span className="badge badge-warn"><WifiOff size={11} /> {staleCount} stale</span>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => void fleet.refetch()}><RefreshCw size={14} /> Refresh</button>
        </div>
      </div>

      {fleet.isError && <div className="alert alert-error">{errorMessage(fleet.error)}</div>}

      <div className="split">
        <div className="card" style={{ overflow: 'hidden' }}>
          <MapViewClient
            height="calc(100vh - 220px)"
            markers={markers}
            center={selectedCoords ?? [23.7806, 90.4074]}
            zoom={selectedTrip ? 14 : 12}
            fitToMarkers={!selectedTrip && markers.length > 0}
            fitKey={`fleet-${markers.length > 0 ? 'ready' : 'empty'}`}
          />
        </div>
        <div className="card">
          <div className="card-head">
            <h3 className="sidebar-title-icon"><Radio size={16} /> Active trips</h3>
            <span className="badge badge-muted">{items.length}</span>
          </div>
          <div className="card-body">
            {fleet.isLoading ? (
              <div className="center-box"><span className="spinner" /> Loading fleet…</div>
            ) : items.length === 0 ? (
              <div className="empty">No active trips right now.</div>
            ) : (
              <div className="map-side-list" style={{ maxHeight: 'calc(100vh - 310px)' }}>
                {items.map((trip) => {
                  const stale = !trip.location || isLocationStale(trip.location.recordedAt);
                  return (
                    <button
                      key={trip.tripId}
                      type="button"
                      className={`trip-mini ${selected === trip.tripId ? 'selected' : ''}`}
                      onClick={() => setSelected(selected === trip.tripId ? null : trip.tripId)}
                    >
                      <div className="trip-mini-top">
                        <strong><span className="route-number" style={{ marginRight: 7 }}>{trip.route?.routeNumber || '—'}</span>{trip.bus?.busNumber}</strong>
                        {stale ? <span className="badge badge-warn"><WifiOff size={11} /> Stale</span> : <StatusBadge status="live" label="Live" />}
                      </div>
                      <div className="small">{trip.route?.routeName}</div>
                      <div className="meta">
                        <span><UserRound size={12} style={{ verticalAlign: '-1px' }} /> {trip.driver?.name || 'No driver'}</span>
                        {trip.driver?.phone && <span>{trip.driver.phone}</span>}
                        <span>{trip.location ? timeAgo(trip.location.recordedAt) : 'No GPS yet'}</span>
                        {trip.eta && <span>ETA {formatEta(trip.eta.etaMinutes)}</span>}
                      </div>
                      {selected === trip.tripId && (
                        <div className="meta" style={{ marginTop: 7 }}>
                          <span>Started {formatTime(trip.startedAt)}</span>
                          {trip.location && <span>Speed {trip.location.speed != null ? `${Math.round(trip.location.speed)} km/h` : '—'}</span>}
                          <Link href={`/tracking/${trip.tripId}`} onClick={(e) => e.stopPropagation()}>Public trip page →</Link>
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
  );
}
