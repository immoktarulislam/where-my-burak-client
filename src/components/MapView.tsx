'use client';

import { useEffect, useMemo, type ReactNode } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapContainer, Marker, Popup, Polyline, TileLayer, useMap } from 'react-leaflet';

export interface MapMarker {
  id: string;
  lat: number;
  lng: number;
  label: string;
  kind?: 'bus' | 'stop' | 'user' | 'selected';
  stale?: boolean;
  popup?: ReactNode | string;
}

export interface MapViewProps {
  center?: [number, number];
  zoom?: number;
  markers?: MapMarker[];
  polyline?: [number, number][];
  height?: number | string;
  fitToMarkers?: boolean;
  fitKey?: string;
  onMarkerClick?: (id: string) => void;
}

const DEFAULT_CENTER: [number, number] = [22.5726, 88.3639];
const escapeHtml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function makeIcon(marker: MapMarker) {
  const kind = marker.kind || 'bus';
  const label = marker.label.length > 7 ? marker.label.slice(0, 7) : marker.label;
  const html = `<div class="map-pin map-pin-${kind}${marker.stale ? ' map-pin-stale' : ''}"><span>${escapeHtml(label)}</span></div>`;
  return L.divIcon({
    className: 'map-pin-wrapper',
    html,
    iconSize: kind === 'stop' ? [22, 22] : [38, 38],
    iconAnchor: kind === 'stop' ? [11, 11] : [19, 19],
    popupAnchor: [0, kind === 'stop' ? -8 : -18],
  });
}

function MapEffects({
  center,
  fitToMarkers,
  fitKey,
  markers,
  zoom,
}: {
  center?: [number, number];
  fitToMarkers?: boolean;
  fitKey?: string;
  markers: MapMarker[];
  zoom: number;
}) {
  const map = useMap();

  useEffect(() => {
    if (fitToMarkers && markers.length > 0) {
      const bounds = L.latLngBounds(markers.map((m) => [m.lat, m.lng] as [number, number]));
      if (bounds.isValid()) {
        map.fitBounds(bounds, { padding: [45, 45], maxZoom: 15 });
        return;
      }
    }
    if (center) {
      map.setView(center, zoom, { animate: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey, center?.[0], center?.[1], zoom]);

  useEffect(() => {
    const timer = setTimeout(() => map.invalidateSize(), 150);
    return () => clearTimeout(timer);
  }, [map]);

  return null;
}

export default function MapView({
  center = DEFAULT_CENTER,
  zoom = 12,
  markers = [],
  polyline = [],
  height = 420,
  fitToMarkers = false,
  fitKey,
  onMarkerClick,
}: MapViewProps) {
  const icons = useMemo(() => markers.map((m) => ({ marker: m, icon: makeIcon(m) })), [markers]);

  return (
    <div className="map-shell" style={{ height: typeof height === 'number' ? `${height}px` : height }}>
      <MapContainer center={center} zoom={zoom} scrollWheelZoom className="leaflet-map">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {polyline.length >= 2 && <Polyline positions={polyline} pathOptions={{ color: '#0f766e', weight: 4, opacity: 0.8 }} />}
        {icons.map(({ marker, icon }) => (
          <Marker
            key={marker.id}
            position={[marker.lat, marker.lng]}
            icon={icon}
            eventHandlers={onMarkerClick ? { click: () => onMarkerClick(marker.id) } : undefined}
          >
            {marker.popup && <Popup>{marker.popup}</Popup>}
          </Marker>
        ))}
        <MapEffects center={center} zoom={zoom} markers={markers} fitToMarkers={fitToMarkers} fitKey={fitKey} />
      </MapContainer>
    </div>
  );
}
