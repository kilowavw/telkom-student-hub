'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { RideStore, type BookingPositionEvent } from './ride-store';
import type { ServiceOrder, SharedLocation } from '@/types/database';

const startupCheckMs = 3000;
const regularCheckMs = 12000;
const startupWindowMs = 18000;

export function useBookingUpdates(id: string, viewerId: string) {
  const [order, setOrder] = useState<ServiceOrder | null | undefined>();
  const [locations, setLocations] = useState<SharedLocation[]>([]);
  const [problem, setProblem] = useState('');
  const [connected, setConnected] = useState(false);
  const reloadRef = useRef<() => void>(() => {});
  const reload = useCallback(() => reloadRef.current(), []);

  useEffect(() => {
    let active = true;
    let realtime = false;
    let latest: ServiceOrder | null | undefined;
    let orderSequence = 0;
    let positionSequence = 0;
    let checkingPositions = false;
    let seenDriver = false;
    let startupUntil = 0;
    let lastCheck = performance.now();
    let timer: number | undefined;
    let unsubscribe: (() => void) | undefined;

    function observeDriver() {
      if (seenDriver) return;
      seenDriver = true;
      if (latest?.customer_id === viewerId && !latest.driver_en_route_at && !latest.driver_arrived_at) void load();
    }

    async function loadPositions() {
      if (!active || checkingPositions || latest?.status !== 'accepted' || document.visibilityState === 'hidden') return;
      checkingPositions = true;
      const current = ++positionSequence;
      try {
        const positions = await RideStore.getBookingLocations(id);
        if (active && current === positionSequence && latest?.status === 'accepted') {
          setLocations(positions);
          if (positions.some((position) => position.role === 'driver')) observeDriver();
        }
      } catch {
        if (active && current === positionSequence) setLocations([]);
      } finally { checkingPositions = false; }
    }

    function livePosition(position: BookingPositionEvent) {
      if (!active || latest?.status !== 'accepted' || document.visibilityState === 'hidden') return;
      positionSequence += 1;
      const role = position.user_id === latest.customer_id ? 'passenger' : 'driver';
      if (role === 'driver' && position.is_sharing) observeDriver();
      setLocations((previous) => {
        const retained = previous.filter((item) => item.role !== role);
        return position.is_sharing ? [...retained, { role, lat: position.lat, lng: position.lng, updated_at: position.updated_at }] : retained;
      });
    }

    async function load() {
      if (!active || document.visibilityState === 'hidden') return;
      const current = ++orderSequence;
      try {
        const booking = await RideStore.getBooking(id);
        if (!active || current !== orderSequence) return;
        if (latest?.status !== 'accepted' && booking?.status === 'accepted') startupUntil = performance.now() + startupWindowMs;
        latest = booking;
        setOrder(booking);
        setProblem('');
        if (booking?.status === 'accepted') void loadPositions();
        else { positionSequence += 1; setLocations([]); }
      } catch {
        if (active && current === orderSequence) setProblem('Data jemputan gagal dimuat. Coba segarkan.');
      }
    }

    function resume() {
      if (document.visibilityState === 'hidden') return;
      startupUntil = performance.now() + startupWindowMs;
      void load();
    }

    reloadRef.current = () => { void load(); };
    if (/^[0-9a-f-]{36}$/i.test(id)) {
      void load();
      try {
        unsubscribe = RideStore.watchBooking(id, load, livePosition, (online) => {
          if (!active) return;
          realtime = online;
          setConnected(online);
          if (online) resume();
        });
      } catch { /* The regular refresh below continues when realtime is unavailable. */ }
      timer = window.setInterval(() => {
        if (document.visibilityState === 'hidden' || (latest && latest.status !== 'accepted' && latest.status !== 'pending')) return;
        const time = performance.now();
        const waitingForDriver = !seenDriver && latest?.status === 'accepted' && latest.customer_id === viewerId && time < startupUntil;
        if (!waitingForDriver && time - lastCheck < regularCheckMs) return;
        lastCheck = time;
        if (!realtime || latest?.status !== 'accepted') void load();
        else void loadPositions();
      }, startupCheckMs);
      document.addEventListener('visibilitychange', resume);
      window.addEventListener('online', resume);
    } else {
      queueMicrotask(() => { if (active) setOrder(null); });
    }

    return () => {
      active = false;
      if (timer !== undefined) window.clearInterval(timer);
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('online', resume);
      unsubscribe?.();
    };
  }, [id, viewerId]);

  return { order, locations, problem, connected, reload };
}
