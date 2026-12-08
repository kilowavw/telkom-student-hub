'use client';

import { useEffect, useRef, useState } from 'react';
import { mapPoint, type MapPoint } from '@/lib/map-places';
import { RideStore } from './ride-store';
import { stopSharingLocation } from './location-stops';

const offlineMessage = 'Koneksi terputus. Posisi akan dikirim setelah tersambung kembali.';

export function useShareRidePosition(id: string, userId: string, accepted: boolean, reload: () => void) {
  const [enabled, setEnabled] = useState(false);
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const delivery = useRef<Promise<void>>(Promise.resolve());
  const sharing = enabled && accepted;

  function start() {
    if (!navigator.geolocation || !window.isSecureContext) {
      setMessage('Pelacakan posisi memerlukan HTTPS dan browser dengan GPS.');
      return;
    }
    setSending(true);
    setMessage('');
    setEnabled(true);
  }

  function stop() {
    setSending(false);
    setEnabled(false);
    setMessage('');
  }

  useEffect(() => {
    if (!sharing) return;
    let alive = true;
    let watch: number | undefined;
    let generation = 0;
    let lastPublish = -Infinity;
    let trailing: number | undefined;
    let reconnectTimer: number | undefined;
    let queued: MapPoint | undefined;
    let latestFix: GeolocationPosition | undefined;
    let inFlight = false;
    let session: { id: string; attempted: boolean; published: boolean } | undefined;

    function clearQueue() {
      if (trailing !== undefined) window.clearTimeout(trailing);
      trailing = undefined;
      queued = undefined;
    }

    function flushPosition() {
      if (!alive || !session || !queued || inFlight || document.visibilityState === 'hidden') return;
      const currentSession = session;
      const remaining = 5000 - (performance.now() - lastPublish);
      if (remaining > 0) {
        trailing ??= window.setTimeout(() => {
          trailing = undefined;
          flushPosition();
        }, Math.ceil(remaining));
        return;
      }
      const point = queued;
      const version = generation;
      clearQueue();
      inFlight = true;
      delivery.current = delivery.current.then(async () => {
        if (!alive || generation !== version || document.visibilityState === 'hidden') return;
        lastPublish = performance.now();
        try {
          currentSession.attempted = true;
          const saved = await RideStore.shareBookingLocation(id, point, currentSession.id);
          if (!saved) {
            if (alive && generation === version) queued ??= point;
            return;
          }
          const firstPublish = !currentSession.published;
          currentSession.published = true;
          if (alive && generation === version) {
            setSending(false);
            setMessage('');
            if (firstPublish) reload();
          }
        } catch {
          if (alive && generation === version) {
            setSending(false);
            setMessage(navigator.onLine === false ? offlineMessage : 'Posisi gagal dikirim. Pelacakan mencoba lagi saat GPS diperbarui.');
          }
        }
      }).finally(() => {
        inFlight = false;
        flushPosition();
      });
    }

    function publish(position: GeolocationPosition, version: number) {
      if (!alive || generation !== version || document.visibilityState === 'hidden') return;
      const point = mapPoint(position.coords.latitude, position.coords.longitude);
      if (!point) return;
      if (position.coords.accuracy > 250) {
        setSending(false);
        setMessage('Sinyal GPS belum cukup akurat. Coba di area terbuka.');
        return;
      }
      if (latestFix && position.timestamp < latestFix.timestamp) return;
      latestFix = position;
      queued = point;
      flushPosition();
    }

    function error(positionError: GeolocationPositionError, version: number) {
      if (!alive || generation !== version) return;
      setSending(false);
      setMessage(positionError.code === 1 ? 'Izin lokasi ditolak. Pin jemput tetap dapat digunakan.'
        : 'Posisi GPS belum tersedia.');
      if (positionError.code === 1) setEnabled(false);
    }

    function pause() {
      generation += 1;
      const previous = session;
      session = undefined;
      if (watch !== undefined) navigator.geolocation.clearWatch(watch);
      watch = undefined;
      clearQueue();
      window.clearTimeout(reconnectTimer);
      latestFix = undefined;
      lastPublish = -Infinity;
      delivery.current = delivery.current.then(async () => {
        if (previous?.attempted) await stopSharingLocation(userId, id, previous.id);
      });
    }

    function resume() {
      if (watch !== undefined || document.visibilityState === 'hidden') return;
      const version = generation;
      session = { id: crypto.randomUUID(), attempted: false, published: false };
      watch = navigator.geolocation.watchPosition(
        (position) => publish(position, version), (reason) => error(reason, version),
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 8000 },
      );
    }

    function visibility() {
      if (document.visibilityState === 'hidden') pause();
      else resume();
    }

    function sample(highAccuracy: boolean) {
      if (watch === undefined || document.visibilityState === 'hidden') return;
      const version = generation;
      navigator.geolocation.getCurrentPosition((position) => publish(position, version), (reason) => error(reason, version),
        { enableHighAccuracy: highAccuracy, timeout: 10000, maximumAge: highAccuracy ? 0 : 10000 });
    }

    function networkLost() {
      clearQueue();
      window.clearTimeout(reconnectTimer);
      latestFix = undefined;
      if (watch === undefined) return;
      setSending(false);
      setMessage(offlineMessage);
    }

    function networkRestored() {
      if (watch === undefined) return;
      clearQueue();
      setSending(true);
      setMessage('Menyambungkan pelacakan GPS kembali…');
      // Give the browser time to restore requests after the online signal.
      window.clearTimeout(reconnectTimer);
      reconnectTimer = window.setTimeout(() => {
        if (latestFix && Date.now() - latestFix.timestamp <= 10000) publish(latestFix, generation);
        else sample(true);
      }, 250);
    }

    resume();
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('offline', networkLost);
    window.addEventListener('online', networkRestored);
    const heartbeat = window.setInterval(() => {
      if (performance.now() - lastPublish >= 16000) sample(false);
    }, 20000);

    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('offline', networkLost);
      window.removeEventListener('online', networkRestored);
      window.clearInterval(heartbeat);
      pause();
    };
  }, [id, userId, reload, sharing]);

  return { sharing, sending, message, start, stop };
}
