'use client';

import { useCallback, useEffect, useState } from 'react';
import { RideStore } from './ride-store';
import type { ServiceListing } from '@/types/database';
import type { MapPoint } from '@/lib/map-places';

export function useRideListings(near?: MapPoint | null, radiusKm = 3) {
  const [snapshot, setSnapshot] = useState<{ key: string; listings: ServiceListing[]; status: 'ready' | 'error' }>();
  const [revision, setRevision] = useState(0);
  const lat = near?.lat;
  const lng = near?.lng;
  const key = [lat, lng, radiusKm, revision].join(':');
  const reload = useCallback(() => setRevision((current) => current + 1), []);

  useEffect(() => {
    let active = true;
    const request = lat === undefined || lng === undefined
      ? RideStore.getListings()
      : RideStore.getNearbyRides({ lat, lng }, radiusKm);
    void request.then((listings) => {
      if (active) setSnapshot({ key, listings, status: 'ready' });
    }).catch(() => { if (active) setSnapshot({ key, listings: [], status: 'error' }); });
    return () => { active = false; };
  }, [key, lat, lng, radiusKm]);

  const data = snapshot?.key === key ? snapshot : undefined;
  return { listings: data?.listings ?? [], status: data?.status ?? 'loading', reload };
}
