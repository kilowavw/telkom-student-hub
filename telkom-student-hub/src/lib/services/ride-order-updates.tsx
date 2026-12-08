'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { useAuth } from '@/lib/auth-context';
import { RideStore } from './ride-store';
import { retryLocationStops } from './location-stops';

const RideOrderUpdates = createContext({ revision: 0, pendingRequests: 0 });

export function RideOrderUpdatesProvider({ children }: { children: ReactNode }) {
  const userId = useAuth().user?.id;
  const router = useRouter();
  const [revision, setRevision] = useState(0);
  const [inbox, setInbox] = useState<{ userId: string; count: number }>();

  useEffect(() => {
    if (!userId) return;
    const owner = userId;
    let active = true;
    let connected = false;
    let sequence = 0;
    let refreshTimer: number | undefined;
    let stopTimer: number | undefined;
    let unsubscribe: (() => void) | undefined;
    const toasts = new Set<string>();

    function refresh() {
      if (!active || document.visibilityState === 'hidden') return;
      const current = ++sequence;
      window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => {
        setRevision((value) => value + 1);
        void RideStore.countPendingRequests(owner).then((count) => {
          if (active && current === sequence) setInbox({ userId: owner, count });
        }).catch(() => { /* Keep the last known count until the server responds. */ });
      }, 120);
    }

    function newRequest(id: string) {
      if (!active || document.visibilityState === 'hidden') return;
      const toastId = 'ride-request:' + id;
      const dismiss = () => { toasts.delete(toastId); };
      toasts.add(toastId);
      toast('Permintaan tumpangan baru', {
        id: toastId,
        description: 'Periksa titik jemput sebelum menerima.',
        action: { label: 'Buka titik jemput', onClick: () => router.push('/bookings/' + id) },
        onDismiss: dismiss,
        onAutoClose: dismiss,
      });
    }

    function retryStops() {
      if (!active || document.visibilityState === 'hidden' || navigator.onLine === false) return;
      void retryLocationStops(owner).then((remaining) => {
        if (!active || !remaining) return;
        window.clearTimeout(stopTimer);
        stopTimer = window.setTimeout(retryStops, 5000);
      });
    }

    function refreshAfterReturn() {
      refresh();
      window.clearTimeout(stopTimer);
      stopTimer = window.setTimeout(retryStops, 350);
    }

    refreshAfterReturn();
    try {
      unsubscribe = RideStore.watchRideOrders(owner, refresh, newRequest, (online) => {
        if (!active) return;
        connected = online;
        if (online) refreshAfterReturn();
      });
    } catch { /* The inbox refreshes while the connection is unavailable. */ }
    const fallback = window.setInterval(() => { if (!connected) refresh(); }, 45000);
    document.addEventListener('visibilitychange', refreshAfterReturn);
    window.addEventListener('online', refreshAfterReturn);

    return () => {
      active = false;
      window.clearTimeout(refreshTimer);
      window.clearTimeout(stopTimer);
      window.clearInterval(fallback);
      document.removeEventListener('visibilitychange', refreshAfterReturn);
      window.removeEventListener('online', refreshAfterReturn);
      unsubscribe?.();
      toasts.forEach((id) => toast.dismiss(id));
    };
  }, [router, userId]);

  const pendingRequests = inbox && inbox.userId === userId ? inbox.count : 0;
  return <RideOrderUpdates.Provider value={{ revision, pendingRequests }}>{children}</RideOrderUpdates.Provider>;
}

export function useRideOrderUpdates() {
  return useContext(RideOrderUpdates);
}
