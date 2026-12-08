'use client';

import { useCallback, useEffect, useState } from 'react';
import { mapPoint, type MapPoint } from './map-places';

type Fix = MapPoint & { accuracy: number };
type AutoLocate = false | 'granted' | 'request';
let latest: { fix: Fix; acquiredAt: number } | undefined;
let pendingFix: Promise<Fix> | undefined;

function requestFix() {
  if (!navigator.geolocation || !window.isSecureContext) {
    return Promise.reject(new Error('Lokasi perangkat memerlukan HTTPS dan browser yang mendukung GPS.'));
  }
  const fresh = latest && Date.now() - latest.acquiredAt < 30000 ? latest.fix : undefined;
  if (fresh) return Promise.resolve(fresh);
  pendingFix ??= new Promise<Fix>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      const point = mapPoint(coords.latitude, coords.longitude);
      if (!point) { reject(new Error('Koordinat GPS tidak valid.')); return; }
      const fix = { ...point, accuracy: coords.accuracy };
      latest = { fix, acquiredAt: Date.now() };
      resolve(fix);
    }, (error) => {
      reject(new Error(error.code === 1 ? 'Izin lokasi ditolak. Kamu masih bisa memilih titik di peta.'
        : 'Lokasi belum ditemukan. Coba lagi atau pilih titik di peta.'));
    }, { enableHighAccuracy: false, maximumAge: 15000, timeout: 10000 });
  }).finally(() => { pendingFix = undefined; });
  return pendingFix;
}

export function useDeviceLocation(auto: AutoLocate = false) {
  const [point, setPoint] = useState<Fix | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const locate = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const fix = await requestFix();
      setPoint(fix);
      return fix;
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Lokasi tidak tersedia.');
      return null;
    }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    if (!auto) return;
    let active = true;
    async function tryLocation() {
      if (auto === 'granted') {
        const permission = await navigator.permissions?.query({ name: 'geolocation' }).catch(() => undefined);
        if (!active || permission?.state !== 'granted') return;
      }
      if (active) void locate();
    }
    queueMicrotask(tryLocation);
    return () => { active = false; };
  }, [auto, locate]);

  return { point, loading, error, locate };
}
