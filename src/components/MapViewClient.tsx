'use client';

import dynamic from 'next/dynamic';

export const MapViewClient = dynamic(() => import('./MapView'), {
  ssr: false,
  loading: () => <div className="map-loading">Loading map…</div>,
});
