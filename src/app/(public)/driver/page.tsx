'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Clock, MapPin, Navigation, Play, Radio, Send, Square, WifiOff } from 'lucide-react';
import { MapViewClient } from '@/components/MapViewClient';
import StatusBadge from '@/components/StatusBadge';
import { api, errorMessage, getToken } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { getSocket } from '@/lib/socket';
import {
  coordsToLatLng,
  formatDateTime,
  formatEta,
  formatTime,
  routePolylineLatLng,
  timeAgo,
} from '@/lib/format';
import type { IncidentItem, Paginated, TrackingView, Trip } from '@/lib/types';

interface SendPayload {
  tripId: string;
  lat: number;
  lng: number;
  speed?: number;
  heading?: number;
  accuracy?: number;
  recordedAt: string;
}

interface LastSent {
  lat: number;
  lng: number;
  at: number;
  tripId: string;
}

const INCIDENT_TYPES = ['traffic', 'breakdown', 'accident', 'security', 'other'];

export default function DriverPage() {
  const { user, loading } = useAuth();
  const queryClient = useQueryClient();
  const isDriver = user?.role === 'driver';

  const tripsQuery = useQuery({
    queryKey: ['driver-trips'],
    queryFn: () => api<Paginated<Trip>>('/trips?limit=50'),
    enabled: isDriver,
    refetchInterval: 30_000,
  });

  const trips = useMemo(() => tripsQuery.data?.items || [], [tripsQuery.data]);
  const activeTrip = useMemo(() => trips.find((t) => t.status === 'active') || null, [trips]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selectedTrip = trips.find((t) => t.id === selectedId) || activeTrip || trips[0] || null;

  const trackingQuery = useQuery({
    queryKey: ['tracking', activeTrip?.id],
    queryFn: () => api<TrackingView>(`/tracking/${activeTrip!.id}`),
    enabled: isDriver && Boolean(activeTrip),
    refetchInterval: 8_000,
  });

  const historyQuery = useQuery({
    queryKey: ['driver-history', activeTrip?.id],
    queryFn: () =>
      api<{ points: Array<{ recordedAt: string; speed: number | null; location: { coordinates: [number, number] } }> }>(
        `/tracking/${activeTrip!.id}/history`,
      ),
    enabled: isDriver && Boolean(activeTrip),
    refetchInterval: 15_000,
  });

  const incidentsQuery = useQuery({
    queryKey: ['my-incidents'],
    queryFn: () => api<{ items: IncidentItem[] }>('/incidents'),
    enabled: isDriver,
    refetchInterval: 30_000,
  });

  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [socketState, setSocketState] = useState<'live' | 'offline'>('offline');
  const [sharing, setSharing] = useState(false);
  const [gpsState, setGpsState] = useState<'idle' | 'requesting' | 'sharing' | 'denied' | 'unavailable' | 'timeout'>('idle');
  const [gpsError, setGpsError] = useState('');
  const [lastSent, setLastSent] = useState<LastSent | null>(null);
  const [lastSendError, setLastSendError] = useState('');
  const [sendCount, setSendCount] = useState(0);
  const [lastPosition, setLastPosition] = useState<[number, number] | null>(null);
  const [manualLat, setManualLat] = useState('22.5839');
  const [manualLng, setManualLng] = useState('88.3425');
  const [incidentType, setIncidentType] = useState('traffic');
  const [incidentDesc, setIncidentDesc] = useState('');
  const [incidentBusy, setIncidentBusy] = useState(false);
  const [incidentMsg, setIncidentMsg] = useState('');

  const sendLocation = useCallback(async (payload: SendPayload): Promise<boolean> => {
    try {
      const token = getToken();
      const socket = token ? getSocket(token) : null;
      let ack: { ok: boolean; error?: { code?: string; message?: string } } | null = null;
      if (socket?.connected) {
        ack = await new Promise((resolve) => {
          let settled = false;
          const timer = setTimeout(() => {
            if (!settled) {
              settled = true;
              resolve({ ok: false, error: { code: 'TIMEOUT', message: 'Socket acknowledgement timeout' } });
            }
          }, 2500);
          socket.emit('bus:location', payload, (response: { ok: boolean; error?: { code?: string; message?: string } }) => {
            if (!settled) {
              settled = true;
              clearTimeout(timer);
              resolve(response || { ok: false, error: { code: 'BAD_ACK', message: 'No acknowledgement' } });
            }
          });
        });
      }
      if (!ack || (!ack.ok && ack.error?.code === 'TIMEOUT')) {
        await api('/tracking/location', { method: 'POST', body: payload });
        ack = { ok: true };
      }
      if (ack.ok) {
        setLastSent({ lat: payload.lat, lng: payload.lng, at: Date.now(), tripId: payload.tripId });
        setLastSendError('');
        setSendCount((c) => c + 1);
        return true;
      }
      if (ack.error?.code === 'RATE_LIMITED') return true;
      setLastSendError(ack.error?.message || 'Location update was rejected');
      return false;
    } catch (error) {
      setLastSendError(errorMessage(error));
      return false;
    }
  }, []);

  useEffect(() => {
    if (!isDriver) return;
    const token = getToken();
    if (!token) return;
    const socket = getSocket(token);
    const onConnect = () => setSocketState('live');
    const onOffline = () => setSocketState('offline');
    if (socket.connected) onConnect();
    socket.on('connect', onConnect);
    socket.on('disconnect', onOffline);
    socket.on('connect_error', onOffline);
    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onOffline);
      socket.off('connect_error', onOffline);
    };
  }, [isDriver]);

  useEffect(() => {
    if (!sharing) return;
    if (!activeTrip) {
      setSharing(false);
      return;
    }
    if (!('geolocation' in navigator)) {
      setGpsState('unavailable');
      setGpsError('Geolocation is not supported by this browser. Use the manual coordinates panel for local testing.');
      setSharing(false);
      return;
    }
    setGpsError('');
    setGpsState('requesting');
    let cancelled = false;
    let lastSentAt = 0;
    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        if (cancelled) return;
        setGpsState('sharing');
        setLastPosition([position.coords.latitude, position.coords.longitude]);
        const now = Date.now();
        if (now - lastSentAt < 3000) return;
        lastSentAt = now;
        const payload: SendPayload = {
          tripId: activeTrip.id,
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          speed:
            position.coords.speed !== null && Number.isFinite(position.coords.speed) && position.coords.speed >= 0
              ? position.coords.speed * 3.6
              : undefined,
          heading:
            position.coords.heading !== null && Number.isFinite(position.coords.heading)
              ? position.coords.heading
              : undefined,
          accuracy: Number.isFinite(position.coords.accuracy) ? position.coords.accuracy : undefined,
          recordedAt: new Date().toISOString(),
        };
        void sendLocation(payload);
      },
      (error) => {
        if (cancelled) return;
        if (error.code === 1) {
          setGpsState('denied');
          setGpsError('Location permission denied. Allow location access in your browser settings to share GPS, or use manual coordinates.');
          setSharing(false);
        } else if (error.code === 2) {
          setGpsState('unavailable');
          setGpsError('GPS position unavailable. Check device location settings.');
        } else {
          setGpsState('timeout');
          setGpsError('GPS fix timed out. Waiting for a better signal…');
        }
      },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 15000 },
    );
    return () => {
      cancelled = true;
      navigator.geolocation.clearWatch(watchId);
    };
  }, [sharing, activeTrip, sendLocation]);

  useEffect(() => {
    if (!activeTrip && sharing) {
      setSharing(false);
      setGpsState('idle');
    }
  }, [activeTrip, sharing]);

  const tripAction = async (tripId: string, action: 'start' | 'end') => {
    setBusyId(tripId);
    setActionError('');
    setNotice('');
    try {
      if (action === 'end' && sharing) setSharing(false);
      await api(`/trips/${tripId}/${action}`, { method: 'POST' });
      setNotice(action === 'start' ? 'Trip started. Location sharing is now accepted for this trip.' : 'Trip ended. GPS updates are now rejected for this trip.');
      if (action === 'start') {
        setSelectedId(tripId);
        queryClient.removeQueries({ queryKey: ['tracking', tripId] });
      } else {
        setGpsState('idle');
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['driver-trips'] }),
        queryClient.invalidateQueries({ queryKey: ['live-trips'] }),
        queryClient.invalidateQueries({ queryKey: ['notifications'] }),
      ]);
    } catch (error) {
      setActionError(errorMessage(error));
    } finally {
      setBusyId(null);
    }
  };

  const sendManual = async () => {
    if (!activeTrip) return;
    const lat = Number(manualLat);
    const lng = Number(manualLng);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      setLastSendError('Enter valid latitude (-90..90) and longitude (-180..180).');
      return;
    }
    const ok = await sendLocation({
      tripId: activeTrip.id,
      lat,
      lng,
      speed: 22,
      heading: 45,
      accuracy: 12,
      recordedAt: new Date().toISOString(),
    });
    if (ok) setLastPosition([lat, lng]);
  };

  const submitIncident = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!activeTrip) return;
    setIncidentMsg('');
    setIncidentBusy(true);
    try {
      await api('/incidents', {
        method: 'POST',
        body: {
          tripId: activeTrip.id,
          type: incidentType,
          description: incidentDesc.trim(),
          ...(lastPosition ? { lng: lastPosition[1], lat: lastPosition[0] } : {}),
        },
      });
      setIncidentDesc('');
      setIncidentMsg('Incident reported to dispatchers.');
      await queryClient.invalidateQueries({ queryKey: ['my-incidents'] });
    } catch (error) {
      setIncidentMsg(errorMessage(error));
    } finally {
      setIncidentBusy(false);
    }
  };

  const mapMarkers = useMemo(() => {
    const view = trackingQuery.data;
    const list: Array<{ id: string; lat: number; lng: number; label: string; kind: 'stop' | 'bus' | 'selected'; popup?: string }> = [];
    for (const stop of view?.route?.stops || []) {
      const pos = coordsToLatLng(stop.location.coordinates);
      if (pos) list.push({ id: `stop-${stop.sequence}`, lat: pos[0], lng: pos[1], label: stop.name, kind: 'stop', popup: stop.name });
    }
    const busPos = coordsToLatLng(view?.location?.location.coordinates);
    if (busPos) list.push({ id: 'driver-bus', lat: busPos[0], lng: busPos[1], label: view?.bus?.busNumber || 'My bus', kind: 'selected', popup: 'My bus' });
    else if (lastPosition) list.push({ id: 'driver-bus', lat: lastPosition[0], lng: lastPosition[1], label: view?.bus?.busNumber || 'My bus', kind: 'selected', popup: 'My last reported position' });
    return list;
  }, [trackingQuery.data, lastPosition]);

  if (loading) return <div className="center-box"><span className="spinner" /> Checking session…</div>;
  if (!user) {
    return (
      <section className="page"><div className="container">
        <div className="empty stack" style={{ alignItems: 'center' }}>
          <Navigation size={26} />
          <h2>Driver login required</h2>
          <p>Sign in with a driver account to view assigned trips and share GPS.</p>
          <Link href="/login" className="btn btn-primary">Driver login</Link>
        </div>
      </div></section>
    );
  }
  if (!isDriver) {
    return (
      <section className="page"><div className="container">
        <div className="empty stack" style={{ alignItems: 'center' }}>
          <AlertTriangle size={26} />
          <h2>Permission denied</h2>
          <p>This console is only available to accounts with the Driver role.</p>
          <Link href="/" className="btn btn-primary">Back to home</Link>
        </div>
      </div></section>
    );
  }

  const incidents = incidentsQuery.data?.items || [];
  const trip = selectedTrip;
  const eta = trackingQuery.data?.eta;

  return (
    <section className="page">
      <div className="container stack">
        <div className="page-head" style={{ marginBottom: 0 }}>
          <div>
            <h1 style={{ fontSize: '2rem' }}>Driver console</h1>
            <p>Start your assigned trip, share GPS and report incidents. Only your own assigned trips are shown.</p>
          </div>
          <div className="row">
            <span className={`badge ${socketState === 'live' ? 'badge-success' : 'badge-warn'}`}>
              <Radio size={11} /> Socket {socketState === 'live' ? 'connected' : 'offline (REST fallback)'}
            </span>
            <span className="badge badge-muted">Reload/trip sync every 30s</span>
          </div>
        </div>

        {actionError && <div className="alert alert-error">{actionError}</div>}
        {notice && <div className="alert alert-success">{notice}</div>}

        {activeTrip && (
          <div className="alert alert-info">
            Active trip: <strong>{activeTrip.route?.routeNumber} · {activeTrip.route?.routeName}</strong> (bus {activeTrip.bus?.busNumber}).
            GPS updates are accepted only for this trip; end it when finished.
          </div>
        )}

        {tripsQuery.isLoading ? (
          <div className="center-box"><span className="spinner" /> Loading your trips…</div>
        ) : tripsQuery.isError ? (
          <div className="alert alert-error">{errorMessage(tripsQuery.error)}</div>
        ) : trips.length === 0 ? (
          <div className="empty">No trips are assigned to your driver profile yet. A dispatcher must schedule one first.</div>
        ) : (
          <div className="grid grid-3">
            {trips.map((item) => (
              <div
                key={item.id}
                className="card card-pad stack"
                style={{ gap: 9, cursor: 'pointer', borderColor: selectedTrip?.id === item.id ? 'var(--primary)' : undefined }}
                onClick={() => setSelectedId(item.id)}
              >
                <div className="row-between">
                  <strong><span className="route-number" style={{ marginRight: 7 }}>{item.route?.routeNumber || '—'}</span>{item.bus?.busNumber}</strong>
                  <StatusBadge status={item.status} />
                </div>
                <div>{item.route?.routeName}</div>
                <div className="muted small">
                  <Clock size={12} style={{ verticalAlign: '-1px' }} /> Scheduled {formatDateTime(item.scheduledStartAt)}
                  {item.startedAt ? ` · started ${formatTime(item.startedAt)}` : ''}
                  {item.endedAt ? ` · ended ${formatTime(item.endedAt)}` : ''}
                </div>
                <div className="row" style={{ marginTop: 2 }}>
                  {item.status === 'scheduled' && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={busyId === item.id || Boolean(activeTrip)}
                      title={activeTrip ? 'End your active trip before starting another' : ''}
                      onClick={(e) => {
                        e.stopPropagation();
                        void tripAction(item.id, 'start');
                      }}
                    >
                      <Play size={14} /> {busyId === item.id ? 'Starting…' : 'Start trip'}
                    </button>
                  )}
                  {item.status === 'active' && (
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      disabled={busyId === item.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        void tripAction(item.id, 'end');
                      }}
                    >
                      <Square size={13} /> {busyId === item.id ? 'Ending…' : 'End trip'}
                    </button>
                  )}
                  {item.status === 'completed' && <Link href={`/tracking/${item.id}`} className="btn btn-outline btn-sm" onClick={(e) => e.stopPropagation()}>Trip info</Link>}
                </div>
              </div>
            ))}
          </div>
        )}

        {activeTrip && (
          <div className="split">
            <div className="stack">
              <div className="card">
                <div className="card-head">
                  <h3 className="sidebar-title-icon"><Navigation size={17} /> GPS location sharing</h3>
                  <StatusBadge status={sharing ? 'live' : 'offline'} label={sharing ? 'Sharing' : 'Stopped'} />
                </div>
                <div className="card-body stack">
                  <p className="small muted">
                    Foreground/background browser GPS is used while this page stays open. Tracking is only accepted during the active trip and
                    stops when you end the trip or close this page. Uninterrupted background tracking is not guaranteed by mobile browsers.
                  </p>
                  <div className="gps-status">
                    <span className={`pulse-dot ${gpsState === 'sharing' ? 'on' : gpsState === 'requesting' ? 'warn' : ''}`} />
                    <span>
                      {gpsState === 'sharing' && 'GPS active — sending updates at most every ~3 seconds (throttled by time/movement).'}
                      {gpsState === 'requesting' && 'Waiting for location permission / GPS fix…'}
                      {gpsState === 'denied' && 'Location permission denied.'}
                      {gpsState === 'unavailable' && 'GPS unavailable on this device.'}
                      {gpsState === 'timeout' && 'GPS fix timed out — retrying via watchPosition.'}
                      {gpsState === 'idle' && 'Sharing is off. Press “Start sharing GPS” to begin.'}
                    </span>
                  </div>
                  {gpsError && <div className="alert alert-warn">{gpsError}</div>}
                  {lastSendError && <div className="alert alert-error">Last update failed: {lastSendError}</div>}
                  <div className="row">
                    {!sharing ? (
                      <button type="button" className="btn btn-primary" onClick={() => { setGpsError(''); setSharing(true); }}>
                        <Navigation size={16} /> Start sharing GPS
                      </button>
                    ) : (
                      <button type="button" className="btn btn-danger" onClick={() => { setSharing(false); setGpsState('idle'); }}>
                        <Square size={14} /> Stop sharing
                      </button>
                    )}
                    <button type="button" className="btn btn-outline" onClick={() => void trackingQuery.refetch()}>
                      Refresh now
                    </button>
                  </div>
                  <div className="grid grid-2" style={{ gap: 10 }}>
                    <div className="card-soft small">
                      <strong>Updates accepted this session</strong>
                      <div style={{ fontSize: '1.4rem', fontWeight: 800 }}>{sendCount}</div>
                      <div className="muted">{lastSent ? `Last accepted ${timeAgo(new Date(lastSent.at).toISOString())}` : 'No update sent yet'}</div>
                    </div>
                    <div className="card-soft small">
                      <strong>Last reported position</strong>
                      <div className="mono">{lastSent ? `${lastSent.lat.toFixed(5)}, ${lastSent.lng.toFixed(5)}` : lastPosition ? `${lastPosition[0].toFixed(5)}, ${lastPosition[1].toFixed(5)}` : '—'}</div>
                      <div className="muted">Server latest: {trackingQuery.data?.location ? `${trackingQuery.data.location.location.coordinates[1].toFixed(5)}, ${trackingQuery.data.location.location.coordinates[0].toFixed(5)} · ${timeAgo(trackingQuery.data.location.recordedAt)}` : 'waiting for first update'}</div>
                    </div>
                  </div>

                  <div className="divider" />
                  <div>
                    <strong className="small">Manual coordinates (desktop / local demo fallback)</strong>
                    <p className="muted small" style={{ marginBottom: 8 }}>
                      Use this when the browser has no GPS. Coordinates must be inside the active route corridor to avoid deviation warnings.
                    </p>
                    <div className="row driver-manual-row">
                      <div className="field" style={{ flex: 1, minWidth: 130 }}>
                        <label htmlFor="manual-lat">Latitude</label>
                        <input id="manual-lat" value={manualLat} onChange={(e) => setManualLat(e.target.value)} />
                      </div>
                      <div className="field" style={{ flex: 1, minWidth: 130 }}>
                        <label htmlFor="manual-lng">Longitude</label>
                        <input id="manual-lng" value={manualLng} onChange={(e) => setManualLng(e.target.value)} />
                      </div>
                      <button type="button" className="btn btn-outline" style={{ alignSelf: 'flex-end' }} onClick={() => void sendManual()}>
                        <Send size={14} /> Send location
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="card">
                <div className="card-head">
                  <h3 className="sidebar-title-icon"><AlertTriangle size={17} /> Report an incident</h3>
                </div>
                <div className="card-body">
                  {incidentMsg && <div className={`alert ${incidentMsg.includes('reported') ? 'alert-success' : 'alert-error'}`} style={{ marginBottom: 12 }}>{incidentMsg}</div>}
                  <form className="stack" style={{ gap: 12 }} onSubmit={submitIncident}>
                    <div className="field">
                      <label htmlFor="incident-type">Incident type</label>
                      <select id="incident-type" value={incidentType} onChange={(e) => setIncidentType(e.target.value)}>
                        {INCIDENT_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor="incident-desc">Description</label>
                      <textarea id="incident-desc" required minLength={3} value={incidentDesc} onChange={(e) => setIncidentDesc(e.target.value)} placeholder="What happened? e.g. heavy traffic near Howrah Station" />
                    </div>
                    <button type="submit" className="btn btn-warn" disabled={incidentBusy} style={{ alignSelf: 'flex-start' }}>
                      {incidentBusy ? 'Sending…' : 'Send incident report'}
                    </button>
                  </form>
                </div>
              </div>
            </div>

            <div className="stack">
              <div className="card" style={{ overflow: 'hidden' }}>
                <div className="card-head">
                  <h3 className="sidebar-title-icon"><MapPin size={16} /> Active trip map</h3>
                  <Link href={`/tracking/${activeTrip.id}`} className="btn btn-outline btn-sm">Passenger view</Link>
                </div>
                <div style={{ padding: 10 }}>
                  <MapViewClient
                    height={330}
                    markers={mapMarkers}
                    polyline={routePolylineLatLng(trackingQuery.data?.route)}
                    fitToMarkers
                    fitKey={`driver-map-${activeTrip.id}`}
                  />
                </div>
              </div>

              <div className="card">
                <div className="card-head">
                  <h3>ETA &amp; progress</h3>
                  <span className="badge badge-muted">Estimated</span>
                </div>
                <div className="card-body stack" style={{ gap: 8 }}>
                  <div className="row-between">
                    <span className="muted small">Next stop</span>
                    <strong>{eta?.nextStopName || '—'}</strong>
                  </div>
                  <div className="row-between">
                    <span className="muted small">ETA to destination</span>
                    <strong>{formatEta(eta?.etaMinutes)}</strong>
                  </div>
                  <div className="row-between">
                    <span className="muted small">Remaining distance</span>
                    <strong>{eta ? `${(eta.distanceRemainingMeters / 1000).toFixed(1)} km` : '—'}</strong>
                  </div>
                  <div className="row-between">
                    <span className="muted small">Server latest update</span>
                    <strong>{trackingQuery.data?.location ? timeAgo(trackingQuery.data.location.recordedAt) : 'None yet'}</strong>
                  </div>
                  {trackingQuery.data?.deviation?.isDeviated && (
                    <div className="alert alert-warn">Route deviation: {trackingQuery.data.deviation.distanceMeters} m from route path.</div>
                  )}
                </div>
              </div>

              <div className="card">
                <div className="card-head">
                  <h3>Recent GPS points</h3>
                  <span className="badge badge-muted">{historyQuery.data?.points.length ?? 0}</span>
                </div>
                <div className="card-body">
                  {testingNoPoints(historyQuery.data?.points)} 
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="card">
          <div className="card-head">
            <h3 className="sidebar-title-icon"><AlertTriangle size={16} /> My incident reports</h3>
            <span className="badge badge-muted">{incidents.length}</span>
          </div>
          <div className="card-body">
            {incidents.length === 0 ? (
              <div className="empty">You have not reported any incidents.</div>
            ) : (
              <div className="stack" style={{ gap: 10 }}>
                {incidents.map((incident) => (
                  <div key={incident._id} className="row-between card-soft">
                    <div>
                      <strong style={{ textTransform: 'capitalize' }}>{incident.type}</strong>
                      <div className="small">{incident.description}</div>
                      <div className="muted small">{formatDateTime(incident.createdAt)}</div>
                    </div>
                    <StatusBadge status={incident.status} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

function testingNoPoints(points?: Array<{ recordedAt: string; speed: number | null; location: { coordinates: [number, number] } }>) {
  if (!points || points.length === 0) return <div className="muted small">No GPS history recorded for this trip yet.</div>;
  const recent = [...points].slice(-5).reverse();
  return (
    <div className="stack" style={{ gap: 8 }}>
      {recent.map((point, index) => (
        <div key={`${point.recordedAt}-${index}`} className="row-between small">
          <span className="mono">{point.location.coordinates[1].toFixed(5)}, {point.location.coordinates[0].toFixed(5)}</span>
          <span className="muted">{point.speed != null ? `${Math.round(point.speed)} km/h` : '—'} · {formatTime(point.recordedAt)}</span>
        </div>
      ))}
    </div>
  );
}
