export const STALE_AFTER_SECONDS = 75;

export function formatDateTime(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function formatTime(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function secondsSince(value?: string | null): number | null {
  if (!value) return null;
  const t = new Date(value).getTime();
  if (Number.isNaN(t)) return null;
  return Math.max(0, Math.round((Date.now() - t) / 1000));
}

export function timeAgo(value?: string | null): string {
  const s = secondsSince(value);
  if (s === null) return 'no updates yet';
  if (s < 5) return 'just now';
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export function isLocationStale(recordedAt?: string | null, staleAfter = STALE_AFTER_SECONDS): boolean {
  const s = secondsSince(recordedAt);
  return s === null || s > staleAfter;
}

export function formatDistance(meters?: number | null): string {
  if (meters === null || meters === undefined) return '—';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

export function formatEta(etaMinutes?: number | null): string {
  if (etaMinutes === null || etaMinutes === undefined) return '—';
  if (etaMinutes < 1) return 'Arriving';
  if (etaMinutes < 60) return `${etaMinutes} min`;
  return `${Math.floor(etaMinutes / 60)}h ${etaMinutes % 60}m`;
}

export function roleLabel(role?: string): string {
  switch (role) {
    case 'super_admin':
      return 'Super Admin';
    case 'dispatcher':
      return 'Dispatcher';
    case 'driver':
      return 'Driver';
    case 'passenger':
      return 'Passenger';
    default:
      return role || 'User';
  }
}

export function statusLabel(status?: string): string {
  if (!status) return '—';
  return status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function toLocalInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function coordsToLatLng(coords?: [number, number] | number[] | null): [number, number] | null {
  if (!coords || coords.length < 2) return null;
  return [coords[1], coords[0]];
}

export function routePolylineLatLng(route?: { path?: { coordinates?: [number, number][] } | null; stops?: Array<{ location?: { coordinates?: [number, number] } }> } | null): [number, number][] {
  if (!route) return [];
  const path = route.path?.coordinates;
  if (Array.isArray(path) && path.length >= 2) return path.map((c) => [c[1], c[0]] as [number, number]);
  return (route.stops || [])
    .map((s) => s.location?.coordinates)
    .filter((c): c is [number, number] => Array.isArray(c) && c.length === 2)
    .map((c) => [c[1], c[0]] as [number, number]);
}

export function normalizeId(value: unknown): string {
  if (!value) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'object' && '_id' in (value as Record<string, unknown>)) return String((value as { _id: unknown })._id);
  return String(value);
}
