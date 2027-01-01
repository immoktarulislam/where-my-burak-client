'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, BarChart3, BusFront, CalendarClock, MapPinned, Route as RouteIcon, Users, WifiOff } from 'lucide-react';
import { MapViewClient } from '@/components/MapViewClient';
import StatusBadge from '@/components/StatusBadge';
import { api, errorMessage } from '@/lib/api';
import { useLiveTrips } from '@/hooks/useLiveTrips';
import { coordsToLatLng, formatDateTime, formatEta, isLocationStale, timeAgo } from '@/lib/format';
import type { LiveTrip, Trip } from '@/lib/types';

interface DashboardData {
  counts: {
    users: number;
    activeBuses: number;
    totalBuses: number;
    activeDrivers: number;
    totalDrivers: number;
    activeRoutes: number;
    totalRoutes: number;
    activeTrips: number;
    scheduledTrips: number;
    completedTrips: number;
    openIncidents: number;
    staleVehicles: number;
  };
  usersByRole: Record<string, number>;
  activeTrips: LiveTrip[];
  recentTrips: Trip[];
  generatedAt: string;
}

export default function AdminDashboardPage() {
  const dashboard = useQuery({
    queryKey: ['admin-dashboard'],
    queryFn: () => api<DashboardData>('/admin/dashboard'),
    refetchInterval: 20_000,
  });
  const live = useLiveTrips();

  if (dashboard.isLoading) return <div className="center-box"><span className="spinner" /> Loading dashboard…</div>;
  if (dashboard.isError || !dashboard.data) {
    return (
      <div className="stack">
        <h1 style={{ fontSize: '1.7rem' }}>Dashboard</h1>
        <div className="alert alert-error">{errorMessage(dashboard.error)}</div>
        <button type="button" className="btn btn-primary" style={{ alignSelf: 'flex-start' }} onClick={() => void dashboard.refetch()}>Retry</button>
      </div>
    );
  }

  const d = dashboard.data;
  const trips = live.data?.items || d.activeTrips;
  const markers = trips
    .map((trip) => {
      const pos = coordsToLatLng(trip.location?.location.coordinates);
      if (!pos) return null;
      return {
        id: trip.tripId,
        lat: pos[0],
        lng: pos[1],
        label: trip.bus?.busNumber || 'Bus',
        kind: 'bus' as const,
        stale: isLocationStale(trip.location?.recordedAt),
        popup: `${trip.bus?.busNumber} · ${trip.route?.routeNumber} (${trip.route?.routeName})`,
      };
    })
    .filter(Boolean) as Array<{ id: string; lat: number; lng: number; label: string; kind: 'bus'; stale: boolean; popup: string }>;

  const online = trips.filter((t) => t.location && !isLocationStale(t.location.recordedAt)).length;

  const cards = [
    { label: 'Active trips', value: d.counts.activeTrips, sub: `${d.counts.scheduledTrips} scheduled`, icon: CalendarClock, href: '/admin/trips' },
    { label: 'Active buses', value: d.counts.activeBuses, sub: `${d.counts.totalBuses} total buses`, icon: BusFront, href: '/admin/buses' },
    { label: 'Active drivers', value: d.counts.activeDrivers, sub: `${d.counts.totalDrivers} profiles`, icon: Users, href: '/admin/drivers' },
    { label: 'Published routes', value: d.counts.activeRoutes, sub: `${d.counts.totalRoutes} total routes`, icon: RouteIcon, href: '/admin/routes' },
    { label: 'Online vehicles', value: online, sub: `${trips.length - online} stale / no signal`, icon: MapPinned, href: '/admin/live-map' },
    { label: 'Open incidents', value: d.counts.openIncidents, sub: 'Needs dispatcher attention', icon: AlertTriangle, href: '/admin/incidents' },
    { label: 'Completed trips', value: d.counts.completedTrips, sub: 'All time', icon: BarChart3, href: '/admin/reports' },
    { label: 'Total users', value: d.counts.users, sub: `${d.usersByRole.passenger || 0} passengers`, icon: Users, href: '/admin/users' },
  ];

  return (
    <div className="stack">
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <h1 style={{ fontSize: '1.7rem' }}>Operations dashboard</h1>
          <p>Live overview of the SmartBus pilot network.</p>
        </div>
        <div className="row">
          <span className="badge badge-muted">Refreshed {timeAgo(d.generatedAt)}</span>
          <Link href="/admin/live-map" className="btn btn-primary btn-sm"><MapPinned size={14} /> Open fleet map</Link>
        </div>
      </div>

      <div className="grid grid-4">
        {cards.map(({ label, value, sub, icon: Icon, href }) => (
          <Link key={label} href={href} className="stat-card" style={{ color: 'inherit', textDecoration: 'none' }}>
            <span className="stat-icon"><Icon size={19} /></span>
            <div className="stat-value">{value}</div>
            <div className="stat-label">{label}</div>
            <div className="muted small" style={{ marginTop: 3 }}>{sub}</div>
          </Link>
        ))}
      </div>

      <div className="split">
        <div className="card">
          <div className="card-head">
            <div>
              <h3>Active fleet map</h3>
              <p className="muted small">{online} reporting online · {trips.length - online} stale or waiting for GPS</p>
            </div>
            <Link href="/admin/live-map" className="btn btn-outline btn-sm">Details</Link>
          </div>
          <div style={{ padding: 12 }}>
            <MapViewClient height={390} markers={markers} fitToMarkers fitKey={`admin-dash-${markers.length > 0 ? 'live' : 'empty'}`} />
          </div>
        </div>
        <div className="card">
          <div className="card-head">
            <h3>Active trips</h3>
            <span className="badge badge-muted">{trips.length}</span>
          </div>
          <div className="card-body">
            {trips.length === 0 ? (
              <div className="empty">No active trips. Schedule one from the Trips page.</div>
            ) : (
              <div className="map-side-list" style={{ maxHeight: 412 }}>
                {trips.map((trip) => {
                  const stale = !trip.location || isLocationStale(trip.location.recordedAt);
                  return (
                    <Link key={trip.tripId} href={`/tracking/${trip.tripId}`} className="trip-mini">
                      <div className="trip-mini-top">
                        <strong>{trip.bus?.busNumber} · {trip.route?.routeNumber}</strong>
                        {stale ? <span className="badge badge-warn"><WifiOff size={11} /> Stale</span> : <StatusBadge status="live" label="Live" />}
                      </div>
                      <div className="small">{trip.route?.routeName}</div>
                      <div className="meta">
                        <span>{trip.location ? timeAgo(trip.location.recordedAt) : 'No GPS yet'}</span>
                        {trip.eta && <span>ETA {formatEta(trip.eta.etaMinutes)}</span>}
                        {trip.driver?.name && <span>Driver: {trip.driver.name}</span>}
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <h3>Recent trips</h3>
          <Link href="/admin/trips" className="btn btn-outline btn-sm">Manage trips</Link>
        </div>
        <div className="table-wrap" style={{ boxShadow: 'none', border: 0, borderRadius: 0 }}>
          <table>
            <thead>
              <tr>
                <th>Route</th>
                <th>Bus</th>
                <th>Driver</th>
                <th>Scheduled start</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {d.recentTrips.map((trip) => (
                <tr key={trip.id}>
                  <td data-label="Route"><strong>{trip.route?.routeNumber}</strong> · {trip.route?.routeName}</td>
                  <td data-label="Bus">{trip.bus?.busNumber}</td>
                  <td data-label="Driver">{trip.driver?.name || '—'}</td>
                  <td data-label="Scheduled start">{formatDateTime(trip.scheduledStartAt)}</td>
                  <td data-label="Status"><StatusBadge status={trip.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
