'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Clock, Copy, Gauge, Info, MapPin, Radio, RefreshCw, Route as RouteIcon, WifiOff } from 'lucide-react';
import { MapViewClient } from '@/components/MapViewClient';
import StatusBadge from '@/components/StatusBadge';
import { api, ApiError, errorMessage, getToken } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { getSocket } from '@/lib/socket';
import {
  coordsToLatLng,
  formatDistance,
  formatEta,
  formatTime,
  isLocationStale,
  routePolylineLatLng,
  timeAgo,
} from '@/lib/format';
import type { LocationUpdatePayload, TrackingView } from '@/lib/types';

interface DelayNotice {
  delayMinutes: number;
  reason: string;
}

export default function TrackingPage() {
  const params = useParams<{ tripId: string }>();
  const tripId = String(params.tripId);
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [socketState, setSocketState] = useState<'live' | 'polling'>('polling');
  const [delayNotice, setDelayNotice] = useState<DelayNotice | null>(null);
  const [copied, setCopied] = useState(false);

  const tracking = useQuery({
    queryKey: ['tracking', tripId],
    queryFn: () => api<TrackingView>(`/tracking/${tripId}`),
    refetchInterval: socketState === 'live' ? 20_000 : 6_000,
    retry: (count, error) => !(error instanceof ApiError && (error.status === 403 || error.status === 404)) && count < 1,
  });

  useEffect(() => {
    if (!user) {
      setSocketState('polling');
      return;
    }
    const token = getToken();
    if (!token) return;
    const socket = getSocket(token);

    const join = () => {
      setSocketState('live');
      socket.emit('trip:join', { tripId }, (ack: { ok: boolean }) => {
        if (!ack?.ok) setSocketState('polling');
      });
    };
    const onDisconnect = () => setSocketState('polling');
    const onLocation = (payload: LocationUpdatePayload) => {
      if (payload.tripId !== tripId) return;
      queryClient.setQueryData<TrackingView>(['tracking', tripId], (old) => {
        if (!old) return old;
        return {
          ...old,
          status: 'active',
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
          lastUpdatedAt: payload.recordedAt,
          deviation: payload.deviation,
          eta: payload.eta,
        };
      });
    };
    const onEnded = (payload: { tripId?: string }) => {
      if (payload?.tripId === tripId) void queryClient.invalidateQueries({ queryKey: ['tracking', tripId] });
    };
    const onDelay = (payload: { tripId?: string; delayMinutes?: number; reason?: string }) => {
      if (payload?.tripId === tripId && payload.delayMinutes && payload.reason) {
        setDelayNotice({ delayMinutes: payload.delayMinutes, reason: payload.reason });
      }
    };

    if (socket.connected) join();
    socket.on('connect', join);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onDisconnect);
    socket.on('bus:location:update', onLocation);
    socket.on('trip:ended', onEnded);
    socket.on('bus:delay', onDelay);

    return () => {
      socket.off('connect', join);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onDisconnect);
      socket.off('bus:location:update', onLocation);
      socket.off('trip:ended', onEnded);
      socket.off('bus:delay', onDelay);
      socket.emit('trip:leave', { tripId });
    };
  }, [user, tripId, queryClient]);

  const view = tracking.data;
  const busPos = coordsToLatLng(view?.location?.location.coordinates);
  const routeStops = useMemo(
    () => [...(view?.route?.stops || [])].sort((a, b) => a.sequence - b.sequence),
    [view?.route?.stops],
  );
  const etaBySequence = useMemo(() => {
    const map = new Map<number, { etaMinutes: number; estimatedAt: string; distanceMeters: number }>();
    for (const stop of view?.eta?.stops || []) {
      map.set(stop.sequence, { etaMinutes: stop.etaMinutes, estimatedAt: stop.estimatedAt, distanceMeters: stop.distanceMeters });
    }
    return map;
  }, [view?.eta?.stops]);

  const markers = useMemo(() => {
    const list: Array<{ id: string; lat: number; lng: number; label: string; kind: 'stop' | 'bus' | 'selected'; stale?: boolean; popup?: string }> = [];
    for (const stop of routeStops) {
      const pos = coordsToLatLng(stop.location.coordinates);
      if (!pos) continue;
      const info = etaBySequence.get(stop.sequence);
      list.push({
        id: `stop-${stop.sequence}`,
        lat: pos[0],
        lng: pos[1],
        label: stop.name,
        kind: 'stop',
        popup: `${stop.sequence}. ${stop.name}${info ? ` — ETA ${info.etaMinutes} min (estimated)` : ''}`,
      });
    }
    if (busPos) {
      list.push({
        id: 'current-bus',
        lat: busPos[0],
        lng: busPos[1],
        label: view?.bus?.busNumber || 'Bus',
        kind: 'selected',
        stale: !view?.location || isLocationStale(view.location.recordedAt),
        popup: `${view?.bus?.busNumber || 'Bus'} — last update ${view?.location ? timeAgo(view.location.recordedAt) : 'never'}`,
      });
    }
    return list;
  }, [routeStops, busPos, etaBySequence, view?.bus?.busNumber, view?.location]);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  if (tracking.isLoading) {
    return <div className="center-box"><span className="spinner" /> Loading live trip…</div>;
  }
  if (tracking.isError || !view) {
    const err = tracking.error;
    const status = err instanceof ApiError ? err.status : 0;
    return (
      <section className="page">
        <div className="container">
          <div className="empty stack" style={{ alignItems: 'center' }}>
            <WifiOff size={28} />
            <h2>{status === 404 ? 'Trip not found' : status === 403 ? 'This trip is not live' : 'Unable to load trip'}</h2>
            <p>
              {status === 403
                ? 'Only active trips are public. The trip may have been completed, cancelled or not started yet.'
                : errorMessage(err)}
            </p>
            <Link href="/live" className="btn btn-primary">Back to live map</Link>
          </div>
        </div>
      </section>
    );
  }

  const stale = !view.location || isLocationStale(view.location.recordedAt);
  const eta = view.eta;
  const nextSequence = eta?.stops?.[0]?.sequence ?? null;
  const active = view.status === 'active';
  const recordedAt = view.location?.recordedAt;

  return (
    <section className="page">
      <div className="container stack">
        <div className="row-between">
          <div>
            <div className="row small" style={{ marginBottom: 5 }}>
              <Link href="/live">← Live map</Link>
              {view.route?.id && <Link href={`/routes/${view.route.id}`}>Route details</Link>}
            </div>
            <div className="row">
              <span className="route-number" style={{ height: 32, fontSize: '0.95rem' }}>{view.route?.routeNumber || '—'}</span>
              <h1 style={{ fontSize: '1.8rem' }}>{view.bus?.busNumber || 'Bus'} · {view.route?.routeName}</h1>
              <StatusBadge status={view.status} />
            </div>
            <p className="muted small" style={{ marginTop: 5 }}>
              Trip {view.tripId.slice(-6)} · Started {formatTime(view.startedAt)} · Updates {user ? (socketState === 'live' ? 'streaming via Socket.IO' : 'polling REST') : 'polling REST (sign in for realtime)'}
            </p>
          </div>
          <div className="row">
            <span className={`badge ${socketState === 'live' ? 'badge-success' : 'badge-muted'}`}>
              <Radio size={11} /> {socketState === 'live' ? 'Realtime' : 'Polling'}
            </span>
            <button type="button" className="btn btn-outline btn-sm" onClick={copyLink}>
              <Copy size={14} /> {copied ? 'Copied!' : 'Share'}
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => void tracking.refetch()}>
              <RefreshCw size={14} /> Refresh
            </button>
          </div>
        </div>

        {!active && (
          <div className="alert alert-warn">
            This trip is <strong>{view.status}</strong> and no longer receives live GPS updates. The last known position and ETA are shown for reference.
          </div>
        )}
        {active && stale && (
          <div className="alert alert-warn">
            <strong>Signal stale / offline.</strong> Last position was received {timeAgo(recordedAt)}. The bus may be out of coverage; ETA below is only a rough estimate.
          </div>
        )}
        {delayNotice && (
          <div className="alert alert-info">
            <strong>Delay notice:</strong> about {delayNotice.delayMinutes} min — {delayNotice.reason}
          </div>
        )}
        {view.deviation?.isDeviated && (
          <div className="alert alert-warn">
            <AlertTriangle size={14} style={{ verticalAlign: '-2px' }} /> Bus is about {formatDistance(view.deviation.distanceMeters)} from the published route path (tolerance {view.deviation.toleranceMeters} m).
          </div>
        )}

        <div className="split">
          <div className="card" style={{ overflow: 'hidden' }}>
            <MapViewClient
              height={520}
              markers={markers}
              polyline={routePolylineLatLng(view.route)}
              fitToMarkers
              fitKey={`trip-map-${tripId}`}
            />
          </div>

          <div className="stack">
            <div className="eta-box">
              <div className="row-between" style={{ alignItems: 'flex-start' }}>
                <div>
                  <div className="eta-label">Estimated arrival at {view.route?.endPoint || 'destination'}</div>
                  <div className="eta-main">{stale && !view.location ? '—' : formatEta(eta?.etaMinutes)}</div>
                </div>
                <span className="badge" style={{ background: 'rgba(255,255,255,.16)', color: '#fff' }}>
                  {stale ? 'Stale data' : 'Live'}
                </span>
              </div>
              <div className="eta-grid">
                <div className="eta-cell">
                  <span>Next stop</span>
                  <strong>{eta?.nextStopName || '—'}</strong>
                </div>
                <div className="eta-cell">
                  <span>Remaining</span>
                  <strong>{formatDistance(eta?.distanceRemainingMeters)}</strong>
                </div>
                <div className="eta-cell">
                  <span>Speed used</span>
                  <strong>{eta?.speedKmh ?? '—'} km/h</strong>
                </div>
                <div className="eta-cell">
                  <span>Last update</span>
                  <strong>{timeAgo(recordedAt)}</strong>
                </div>
              </div>
              <span className="estimate-note"><Info size={12} /> Estimated from route distance &amp; speed — not a guarantee</span>
            </div>

            <div className="card">
              <div className="card-head">
                <h3 className="sidebar-title-icon"><MapPin size={16} /> Bus &amp; route</h3>
                <span className="badge badge-muted">{view.bus?.busType || 'Bus'}</span>
              </div>
              <div className="card-body stack" style={{ gap: 10 }}>
                <div className="row-between">
                  <span className="muted small">Bus number</span>
                  <strong>{view.bus?.busNumber || '—'}</strong>
                </div>
                <div className="row-between">
                  <span className="muted small">Registration</span>
                  <span className="mono">{view.bus?.registrationNumber || '—'}</span>
                </div>
                <div className="row-between">
                  <span className="muted small">Capacity</span>
                  <span>{view.bus?.capacity ?? '—'} seats</span>
                </div>
                <div className="row-between">
                  <span className="muted small">Last GPS fix</span>
                  <span>{recordedAt ? `${formatTime(recordedAt)} (${timeAgo(recordedAt)})` : 'No GPS yet'}</span>
                </div>
                <div className="row-between">
                  <span className="muted small">Signal accuracy</span>
                  <span>{view.location?.accuracy != null ? `±${Math.round(view.location.accuracy)} m` : '—'}</span>
                </div>
                {view.bus?.amenities && view.bus.amenities.length > 0 && (
                  <div className="pill-list">
                    {view.bus.amenities.map((a) => <span key={a} className="pill">{a}</span>)}
                  </div>
                )}
                <div className="muted small" style={{ borderTop: '1px solid var(--line)', paddingTop: 10 }}>
                  <Gauge size={13} style={{ verticalAlign: '-2px' }} /> ETA method: {eta?.method || 'n/a'} · generated {formatTime(eta?.generatedAt)}
                </div>
              </div>
            </div>

            <div className="card">
              <div className="card-head">
                <h3 className="sidebar-title-icon"><RouteIcon size={16} /> Stops &amp; arrival estimates</h3>
                <span className="badge badge-muted">{routeStops.length}</span>
              </div>
              <div className="card-body">
                <ol className="timeline">
                  {routeStops.map((stop) => {
                    const passed = stop.sequence <= (view.currentStopIndex ?? 0);
                    const isNext = stop.sequence === nextSequence && active;
                    const info = etaBySequence.get(stop.sequence);
                    return (
                      <li key={stop.sequence} className={passed ? 'passed' : isNext ? 'next' : ''}>
                        <div className="row-between">
                          <span className="stop-name">{stop.name}</span>
                          {passed ? (
                            <span className="badge badge-muted">Passed</span>
                          ) : info ? (
                            <span className="badge badge-info">
                              <Clock size={11} /> ETA {formatEta(info.etaMinutes)} · {formatTime(info.estimatedAt)}
                            </span>
                          ) : (
                            <span className="muted small">No estimate</span>
                          )}
                        </div>
                        <div className="stop-meta">Stop {stop.sequence}{isNext ? ' · next stop' : ''}</div>
                      </li>
                    );
                  })}
                </ol>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
