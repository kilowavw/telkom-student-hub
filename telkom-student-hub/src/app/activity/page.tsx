'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { CarFront, Clock, Plus, Ticket } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/lib/auth-context';
import { RideStore, activeRide } from '@/lib/services/ride-store';
import { useRideOrderUpdates } from '@/lib/services/ride-order-updates';
import { genderLabel } from '@/lib/ride-options';
import { formatDateTime, formatRupiah } from '@/lib/utils';
import type { ServiceListing } from '@/types/database';
import { Button, buttonVariants } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { RatingAction } from '@/components/ratings/rating-action';
import { RideRoutePreview } from '@/components/rides/ride-route-preview';
import { knownPoint, mapPoint } from '@/lib/map-places';
import { canDrive, canRequest } from '@/lib/ride-roles';

const orderLabels = {
  pending: 'Menunggu konfirmasi', accepted: 'Diterima', rejected: 'Ditolak', cancelled: 'Dibatalkan', completed: 'Selesai',
};
const rideLabels = { active: 'Terbit', cancelled: 'Dibatalkan', completed: 'Selesai' };

function Activity() {
  const params = useSearchParams();
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const userId = user?.id;
  const { revision: orderRevision } = useRideOrderUpdates();
  const driving = canDrive(user);
  const riding = canRequest(user);
  const tab = driving && (!riding || params.get('tab') === 'driver') ? 'driver' : 'passenger';
  const [snapshot, setSnapshot] = useState<{ userId: string; data: Awaited<ReturnType<typeof RideStore.getActivity>> }>();
  const data = snapshot?.userId === userId ? snapshot?.data : null;
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [confirmation, setConfirmation] = useState<{ ride: ServiceListing; status: 'completed' | 'cancelled' } | null>(null);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    void RideStore.getActivity(userId).then((next) => {
      if (active) { setSnapshot({ userId, data: next }); setFailed(false); }
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [userId, revision, orderRevision]);

  const reload = () => setRevision((current) => current + 1);
  async function change(action: () => Promise<void>, success: string) {
    setBusy(true);
    try {
      await action();
      toast.success(success);
      reload();
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Status gagal diubah.');
      return false;
    } finally { setBusy(false); }
  }

  if (isLoading) return <p role="status">Memuat akun…</p>;
  if (!user) return <div className="surface-panel mx-auto max-w-xl p-6 sm:p-9"><Clock className="mb-4 h-7 w-7 text-rose-700" />
    <h1 className="page-title">Aktivitas</h1><p className="mt-3 text-sm text-slate-600">Masuk untuk mengelola pesanan dan tebenganmu.</p>
    <Link href="/login" className={buttonVariants({ className: 'mt-5' })}>Masuk</Link></div>;

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="page-title">Aktivitas perjalanan</h1><p className="mt-2 text-sm text-slate-600">Lihat pesanan dan titik jemput perjalananmu.</p></div>
        {driving && <Link href="/rides/create" className={buttonVariants({ className: 'gap-2' })}><Plus className="h-4 w-4" /> Beri tebengan</Link>}
      </header>
      {driving && riding && <div className="flex gap-2 border-b border-border pb-3" aria-label="Peran perjalanan">
        <Button type="button" variant={tab === 'passenger' ? 'default' : 'outline'} aria-pressed={tab === 'passenger'} onClick={() => router.replace('/activity', { scroll: false })}><Ticket className="mr-2 h-4 w-4" />Penumpang</Button>
        <Button type="button" variant={tab === 'driver' ? 'default' : 'outline'} aria-pressed={tab === 'driver'} onClick={() => router.replace('/activity?tab=driver', { scroll: false })}><CarFront className="mr-2 h-4 w-4" />Pengemudi</Button>
      </div>}

      {failed ? <p className="surface-panel p-4 text-sm" role="alert">Aktivitas gagal dimuat. <button onClick={reload} className="font-bold text-rose-700 underline">Coba lagi</button></p>
        : !data ? <p role="status">Memuat aktivitas…</p>
        : tab === 'passenger' ? (
          <section className="grid gap-3" aria-label="Pesanan saya">
            {!data.bookings.length && <div className="surface-panel p-6"><h2 className="font-bold">Belum ada pesanan</h2><Link href="/search" className="mt-2 inline-block text-sm font-semibold text-rose-700 underline">Cari tumpangan</Link></div>}
            {data.bookings.map((order) => <article key={order.id} className="surface-panel grid gap-3 p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div><h2 className="font-bold">{order.listing?.title ?? 'Pesanan tumpangan'}</h2>
                  <p className="mt-1 text-sm text-slate-600">{order.provider?.display_name ?? 'Pengemudi'}{order.listing && ' · ' + formatDateTime(order.listing.scheduled_at) + ' WIB'}</p></div>
                <span className="status-chip" data-status={order.status}>{orderLabels[order.status]}</span>
              </div>
              {order.listing && <RideRoutePreview localOnly origin={order.pickup_label ?? order.listing.origin} destination={order.listing.destination}
                from={mapPoint(order.pickup_lat, order.pickup_lng) ?? mapPoint(order.listing.origin_lat, order.listing.origin_lng) ?? knownPoint(order.listing.origin)}
                to={mapPoint(order.listing.destination_lat, order.listing.destination_lng) ?? knownPoint(order.listing.destination)}
                onExpand={() => router.push('/bookings/' + order.id)} />}
              <p className="text-sm">{order.quantity} kursi · <strong>{formatRupiah(order.total_price)}</strong>{order.passenger_gender && ' · ' + genderLabel(order.passenger_gender)}</p>
              {order.note && <p className="text-sm text-slate-600">{order.note}</p>}
              <div className="flex flex-wrap gap-2">
                <Link href={'/bookings/' + order.id} className={buttonVariants({ size: 'sm', variant: 'outline' })}>Buka titik jemput</Link>
                <Link href={'/rides/' + order.listing_id} className={buttonVariants({ size: 'sm', variant: 'ghost' })}>Detail perjalanan</Link>
                {(order.status === 'pending' || (order.status === 'accepted' && order.listing && activeRide(order.listing))) &&
                  <Button size="sm" variant="ghost" disabled={busy} onClick={() => void change(() => RideStore.updateOrderStatus(order.id, 'cancelled'), 'Pesanan dibatalkan.')}>Batalkan pesanan</Button>}
                <RatingAction order={order} recipientName={order.provider?.display_name ?? 'pengemudi'} onSuccess={reload} />
              </div>
            </article>)}
          </section>
        ) : (
          <section className="grid gap-4" aria-label="Tebengan saya">
            {!data.listings.length && <div className="surface-panel p-6"><h2 className="font-bold">Belum ada tebengan</h2><p className="mt-1 text-sm text-slate-600">Publikasikan perjalanan untuk menerima permintaan penumpang.</p></div>}
            {data.listings.map((ride) => {
              const incoming = data.incoming.filter((order) => order.listing_id === ride.id);
              return <article key={ride.id} className="surface-panel grid gap-4 p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div><h2 className="font-bold">{ride.title}</h2><p className="mt-1 text-sm text-slate-600">{formatDateTime(ride.scheduled_at)} WIB · {ride.available_capacity}/{ride.capacity} kursi tersedia</p></div>
                  <span className="status-chip" data-status={ride.status}>{ride.status === 'active' && !activeRide(ride) ? 'Jadwal lewat' : ride.is_request_match && ride.status === 'active' ? 'Tawaran diterima' : rideLabels[ride.status]}</span>
                </div>
                <RideRoutePreview origin={ride.origin} destination={ride.destination} localOnly={ride.is_request_match}
                  from={mapPoint(ride.origin_lat, ride.origin_lng) ?? knownPoint(ride.origin)}
                  to={mapPoint(ride.destination_lat, ride.destination_lng) ?? knownPoint(ride.destination)}
                  onExpand={() => router.push('/rides/' + ride.id)} />
                <div className="border-y border-border py-3">
                  <h3 className="mb-2 text-sm font-bold">Permintaan penumpang ({incoming.length})</h3>
                  {!incoming.length && <p className="text-sm text-slate-600">Belum ada permintaan.</p>}
                  {incoming.map((order) => <div key={order.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-border py-2.5 last:border-0">
                    <div><p className="text-sm font-semibold">{order.customer?.display_name ?? 'Penumpang'}</p>
                      <p className="text-xs text-slate-600">{order.quantity} kursi · {orderLabels[order.status]}{order.passenger_gender && ' · ' + genderLabel(order.passenger_gender)}</p>
                      {order.note && <p className="mt-0.5 break-words text-sm text-slate-700">{order.note}</p>}
                      {order.pickup_label && <p className="mt-0.5 break-words text-sm text-slate-700">Jemput di {order.pickup_label}</p>}
                      <Link href={'/bookings/' + order.id} className="mt-1 inline-flex rounded-md py-1 text-sm font-semibold text-rose-700 underline-offset-2 hover:underline">Buka titik jemput</Link>
                    </div>
                    {order.status === 'pending' && <div className="flex gap-2">
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => void change(() => RideStore.updateOrderStatus(order.id, 'rejected'), 'Permintaan ditolak.')}>Tolak</Button>
                      <Button size="sm" disabled={busy || !activeRide(ride) || order.quantity > ride.available_capacity}
                        onClick={() => void change(() => RideStore.updateOrderStatus(order.id, 'accepted'), 'Permintaan diterima.')}>Terima</Button>
                    </div>}
                    <RatingAction order={order} recipientName={order.customer?.display_name ?? 'penumpang'} onSuccess={reload} />
                  </div>)}
                </div>
                {ride.status === 'active' && <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => setConfirmation({ ride, status: 'cancelled' })}>Batalkan tebengan</Button>
                  <Button size="sm" disabled={busy} onClick={() => setConfirmation({ ride, status: 'completed' })}>Selesaikan perjalanan</Button>
                </div>}
              </article>;
            })}
          </section>
        )}

      {confirmation && <Dialog isOpen title={confirmation.status === 'completed' ? 'Selesaikan perjalanan?' : 'Batalkan tebengan?'}
        description={confirmation.status === 'completed' ? 'Pesanan yang diterima ikut selesai. Permintaan yang masih menunggu akan dibatalkan.' : 'Pesanan yang diterima dan yang masih menunggu ikut dibatalkan.'}
        onClose={() => { if (!busy) setConfirmation(null); }}>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" disabled={busy} onClick={() => setConfirmation(null)}>Kembali</Button>
          <Button disabled={busy} onClick={async () => {
            if (await change(() => RideStore.closeRide(confirmation.ride.id, confirmation.status), 'Status tebengan diperbarui.')) setConfirmation(null);
          }}>{confirmation.status === 'completed' ? 'Selesaikan' : 'Batalkan tebengan'}</Button>
        </div>
      </Dialog>}
    </div>
  );
}

export default function ActivityPage() {
  return <Suspense fallback={<p role="status">Memuat aktivitas…</p>}><Activity /></Suspense>;
}
