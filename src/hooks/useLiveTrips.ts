'use client';

import { useEffect, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, getToken } from '@/lib/api';
import { getSocket } from '@/lib/socket';
import { useAuth } from '@/lib/auth-context';
import type { LiveTrip, LocationUpdatePayload } from '@/lib/types';

interface LiveResponse {
  items: LiveTrip[];
  serverTime?: string;
}

export type SocketState = 'live' | 'polling';

export function useLiveTrips() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ['live-trips'],
    queryFn: () => api<LiveResponse>('/tracking/live'),
    refetchInterval: 15_000,
  });

  const tripIds = useMemo(() => (query.data?.items || []).map((t) => t.tripId), [query.data]);
  const tripKey = tripIds.join(',');

  useEffect(() => {
    if (!user) return;
    const token = getToken();
    if (!token) return;
    const socket = getSocket(token);
    const ids = tripKey ? tripKey.split(',') : [];

    const joinAll = () => {
      for (const tripId of ids) socket.emit('trip:join', { tripId });
    };
    const onLocation = (payload: LocationUpdatePayload) => {
      queryClient.setQueryData<LiveResponse>(['live-trips'], (old) => {
        if (!old) return old;
        return {
          ...old,
          items: old.items.map((trip) =>
            trip.tripId === payload.tripId
              ? {
                  ...trip,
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
              : trip,
          ),
        };
      });
    };
    const refresh = () => {
      void queryClient.invalidateQueries({ queryKey: ['live-trips'] });
    };

    if (socket.connected) joinAll();
    socket.on('connect', joinAll);
    socket.on('bus:location:update', onLocation);
    socket.on('trip:started', refresh);
    socket.on('trip:ended', refresh);
    socket.on('bus:delay', refresh);

    return () => {
      socket.off('connect', joinAll);
      socket.off('bus:location:update', onLocation);
      socket.off('trip:started', refresh);
      socket.off('trip:ended', refresh);
      socket.off('bus:delay', refresh);
      for (const tripId of ids) socket.emit('trip:leave', { tripId });
    };
  }, [user, tripKey, queryClient]);

  return query;
}
