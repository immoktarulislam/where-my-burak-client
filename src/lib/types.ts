export type Role = 'super_admin' | 'dispatcher' | 'driver' | 'passenger';

export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
  phone?: string | null;
  avatar?: string | null;
  isActive: boolean;
  createdAt?: string;
}

export interface GeoPoint {
  type: 'Point';
  coordinates: [number, number];
}

export interface Stop {
  name: string;
  sequence: number;
  location: GeoPoint;
}

export interface Bus {
  _id: string;
  id?: string;
  busNumber: string;
  registrationNumber: string;
  busType: string;
  capacity: number;
  amenities: string[];
  status: 'active' | 'maintenance' | 'inactive';
}

export interface RouteStop {
  name: string;
  sequence: number;
  location: GeoPoint;
}

export interface BusRoute {
  _id: string;
  id?: string;
  routeNumber: string;
  routeName: string;
  startPoint: string;
  endPoint: string;
  stops: RouteStop[];
  path?: { type: 'LineString'; coordinates: [number, number][] };
  isActive: boolean;
}

export interface Driver {
  _id: string;
  userId: { _id: string; name: string; email: string; phone?: string; role?: string; isActive?: boolean } | string;
  licenseNumber: string;
  licenseExpiry: string;
  phone?: string | null;
  employmentStatus: 'active' | 'on_leave' | 'inactive';
}

export interface PublicBus {
  id: string;
  busNumber?: string;
  registrationNumber?: string;
  busType?: string;
  capacity?: number;
  amenities?: string[];
  status?: string;
}

export interface PublicRoute {
  id: string;
  routeNumber?: string;
  routeName?: string;
  startPoint?: string;
  endPoint?: string;
  stops?: RouteStop[];
  path?: { type: 'LineString'; coordinates: [number, number][] };
  isActive?: boolean;
}

export interface DriverSummary {
  id: string;
  userId?: string | null;
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  licenseNumber?: string;
  employmentStatus?: string;
}

export interface Trip {
  id: string;
  bus: PublicBus | null;
  route: PublicRoute | null;
  driver?: DriverSummary;
  scheduledStartAt: string;
  startedAt?: string | null;
  endedAt?: string | null;
  status: 'scheduled' | 'active' | 'completed' | 'cancelled';
  currentStopIndex: number;
}

export interface EtaStop {
  name: string;
  sequence: number;
  location: [number, number];
  distanceMeters: number;
  etaSeconds: number;
  etaMinutes: number;
  estimatedAt: string;
}

export interface Eta {
  estimated: true;
  stale: boolean;
  ageSeconds: number | null;
  distanceRemainingMeters: number;
  speedKmh: number;
  etaSeconds: number;
  etaMinutes: number;
  method: string;
  nextStopName: string | null;
  stops: EtaStop[];
  generatedAt: string;
}

export interface LocationInfo {
  tripId: string;
  busId: string;
  location: GeoPoint;
  speed: number | null;
  heading: number | null;
  accuracy: number | null;
  recordedAt: string;
  updatedAt?: string;
}

export interface LiveTrip {
  tripId: string;
  status: string;
  scheduledStartAt: string;
  startedAt?: string | null;
  endedAt?: string | null;
  currentStopIndex: number;
  bus: PublicBus | null;
  route: PublicRoute | null;
  driver?: DriverSummary;
  location: LocationInfo | null;
  stale: boolean;
  ageSeconds: number | null;
  eta: Eta | null;
}

export interface TrackingView {
  tripId: string;
  status: string;
  bus: PublicBus | null;
  route: PublicRoute | null;
  location: LocationInfo | null;
  stale: boolean;
  ageSeconds: number | null;
  lastUpdatedAt: string | null;
  startedAt?: string | null;
  currentStopIndex?: number;
  deviation?: { isDeviated: boolean; distanceMeters: number; toleranceMeters: number } | null;
  eta: Eta | null;
}

export interface LocationUpdatePayload {
  tripId: string;
  busId: string;
  location: GeoPoint;
  speed: number | null;
  heading: number | null;
  accuracy: number | null;
  recordedAt: string;
  updatedAt: string;
  serverTime: string;
  deviation: { isDeviated: boolean; distanceMeters: number; toleranceMeters: number };
  eta: Eta;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page?: number;
  limit?: number;
}

export interface NotificationItem {
  _id: string;
  title: string;
  message: string;
  type: string;
  isRead: boolean;
  createdAt: string;
}

export interface IncidentItem {
  _id: string;
  tripId: string | { _id: string; status?: string; scheduledStartAt?: string };
  type: string;
  description: string;
  status: 'open' | 'acknowledged' | 'resolved';
  createdAt: string;
}

export interface FavoriteItem {
  _id: string;
  routeId?: BusRoute | null;
  busId?: Bus | null;
  createdAt: string;
}
