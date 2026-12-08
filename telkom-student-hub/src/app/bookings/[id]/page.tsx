'use client';

import { use, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowUpRight, CarFront, Motorbike, Crosshair, MapPin, Navigation, Radio, Ticket } from 'lucide-react';
import { toast } from 'sonner';
import { RideMap } from '@/components/rides/ride-map';
import { BookingReport } from '@/components/reports/booking-report';
import { RatingAction } from '@/components/ratings/rating-action';
import { Avatar } from '@/components/ui/avatar';
import { Button, buttonVariants } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { useAuth } from '@/lib/auth-context';
import { mapPoint, knownPoint, type MapPoint } from '@/lib/map-places';
import { RideStore } from '@/lib/services/ride-store';
import { useBookingUpdates } from '@/lib/services/use-booking-updates';
import { useShareRidePosition } from '@/lib/services/use-share-ride-position';
import { formatDateTime, formatRupiah } from '@/lib/utils';
import type { ServiceOrder } from '@/types/database';

function bookingStage(order: ServiceOrder) {
  if (order.status === 'accepted') {
    if (order.ride_started_at) return 'Sedang dalam perjalanan';
    if (order.driver_arrived_at) return 'Pengemudi sudah tiba';
    if (order.driver_en_route_at) return 'Pengemudi menuju lokasi jemput';
    return 'Jemputan dikonfirmasi';
  }
  const stages = { pending: 'Menunggu pengemudi', completed: 'Perjalanan selesai', cancelled: 'Dibatalkan', rejected: 'Permintaan ditolak' };
  return stages[order.status];
}

function Coordination({ id, userId }: { id: string; userId: string }) {
  const { order, locations, problem, connected, reload } = useBookingUpdates(id, userId);
  const accepted = order?.status === 'accepted';
  const tracking = useShareRidePosition(id, userId, accepted, reload);
  const [busy, setBusy] = useState(false);
  const [finish, setFinish] = useState(false);
  const [chosenView, setChosenView] = useState<'pickup' | 'trip' | null>(null);
  const shared = useMemo(() => locations.map(({ lat, lng, role }) => ({ role, point: { lat, lng } })), [locations]);
  const marker = order ? mapPoint(order.pickup_lat, order.pickup_lng) ?? mapPoint(order.listing?.origin_lat, order.listing?.origin_lng) ?? knownPoint(order.listing?.origin ?? '') : null;

  async function change(action: () => Promise<void>, success: string) {
    setBusy(true);
    try {
      await action();
      reload();
      toast.success(success);
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Perubahan gagal disimpan.');
      return false;
    } finally { setBusy(false); }
  }

  if (!order) {
    if (order === undefined && !problem) return <p role="status">Memuat titik jemput…</p>;
    return <section className="surface-panel p-6">
      <h1 className="page-title">{problem ? 'Jemputan gagal dimuat' : 'Jemputan tidak tersedia'}</h1>
      <p className="mt-3 text-sm text-slate-600">{problem || 'Hanya penumpang dan pengemudi pada pesanan ini yang bisa membukanya.'}</p>
      {problem && <Button variant="outline" className="mt-3" onClick={reload}>Coba lagi</Button>}
      <Link href="/activity" className={buttonVariants({ variant: 'ghost', className: 'mt-3' })}>Ke aktivitas</Link>
    </section>;
  }

  const driver = order.listing?.provider_id === userId;
  const partner = driver ? order.customer : order.provider;
  const vehicle = order.listing?.vehicle;
  const VehicleIcon = vehicle?.type === 'Motor' ? Motorbike : CarFront;
  const name = order.pickup_label ?? order.listing?.origin ?? 'Titik jemput';
  const confirmed = driver ? order.driver_arrived_at : order.passenger_ready_at;
  const partnerLive = shared.some((location) => location.role === (driver ? 'passenger' : 'driver'));
  const hasOwnMarker = shared.some((location) => location.role === (driver ? 'driver' : 'passenger'));
  const destination = order.listing?.destination;
  const target = mapPoint(order.listing?.destination_lat, order.listing?.destination_lng);
  const view = chosenView ?? (order.ride_started_at ? 'trip' : 'pickup');
  const navigation = directions(view === 'trip' ? target : marker, view === 'trip' ? destination ?? name : name);

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <Link href={'/activity' + (driver ? '?tab=driver' : '')} className="inline-flex items-center gap-2 text-sm font-bold text-rose-700"><ArrowLeft className="h-4 w-4" /> Aktivitas</Link>
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="page-title">{order.ride_started_at ? 'Perjalanan' : 'Titik jemput'}</h1>
        <span className="status-chip" data-status={order.status} aria-live="polite">{bookingStage(order)}</span>
      </header>
      <div className="grid items-start gap-4 lg:grid-cols-[1.35fr_1fr]">
        <section className="surface-panel overflow-hidden" aria-label="Peta pesanan">
          <div className="flex gap-2 p-2.5">
            <Button size="sm" variant={view === 'pickup' ? 'default' : 'outline'} aria-pressed={view === 'pickup'} onClick={() => setChosenView('pickup')}><MapPin className="mr-1 h-4 w-4" />Jemputan</Button>
            <Button size="sm" variant={view === 'trip' ? 'default' : 'outline'} aria-pressed={view === 'trip'} disabled={!destination} onClick={() => setChosenView('trip')}><Navigation className="mr-1 h-4 w-4" />Ke tujuan</Button>
          </div>
          <RideMap origin={name} originPoint={marker} destination={view === 'trip' ? destination : undefined} destinationPoint={view === 'trip' ? target : null}
            sharedLocations={accepted ? shared : undefined} vehicleType={vehicle?.type}
            showPickupRoute={accepted && view === 'pickup' && !order.driver_arrived_at}
            localRoutingOnly pinLabel={view === 'pickup' ? 'Titik jemput bersama' : 'Rute ke tujuan'} className="h-72 rounded-none border-0 sm:h-96" />
          <div className="trip-stops p-4">
            <div className="trip-stop"><span className="stop-letter stop-letter-a">A</span><div className="min-w-0 flex-1"><small>Titik jemput bersama</small><strong>{name}</strong></div></div>
            {destination && <div className="trip-stop"><span className="stop-letter stop-letter-b">B</span><div><small>Tujuan</small><strong>{destination}</strong></div></div>}
          </div>
          <a href={navigation} target="_blank" rel="noreferrer" className={buttonVariants({ variant: 'outline', className: 'm-4 mt-0 gap-2 bg-white' })}>
            <Navigation className="h-4 w-4" />{view === 'trip' ? 'Buka petunjuk ke tujuan' : 'Arah ke titik jemput'}<ArrowUpRight className="h-4 w-4" />
          </a>
        </section>
        <section className="surface-panel grid gap-4 p-4 sm:p-5" aria-label="Status jemputan">
          <div className="flex items-center gap-3">
            <Avatar src={partner?.avatar_url} fallback={partner?.display_name} />
            <div><strong className="block">{partner?.display_name ?? (driver ? 'Penumpang' : 'Pengemudi')}</strong>
              <small className="text-slate-600">{driver ? 'Penumpang kamu' : 'Pengemudi kamu'}</small></div>
          </div>
          <div className="grid gap-1 border-y border-border py-3 text-sm">
            {order.listing && <p>{formatDateTime(order.listing.scheduled_at)} WIB</p>}
            <p className="text-slate-700">{order.quantity} kursi · <strong>{formatRupiah(order.total_price)}</strong></p>
            {vehicle && <p className="flex items-center gap-2 text-slate-700"><VehicleIcon className="h-4 w-4" />
              {[vehicle.type, vehicle.brand, vehicle.model, vehicle.color].filter(Boolean).join(' ')}</p>}
            {order.note && <p className="break-words text-slate-700">Catatan: {order.note}</p>}
          </div>
          {order.status === 'pending' && <p className="text-sm text-slate-600">{driver
            ? 'Periksa titik jemput sebelum menerima permintaan.' : 'Pengemudi akan meninjau permintaan dan pin jemput ini.'}</p>}
          {order.status === 'pending' && driver && <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" disabled={busy} onClick={() => void change(() => RideStore.updateOrderStatus(id, 'rejected'), 'Permintaan ditolak.')}>Tolak</Button>
            <Button disabled={busy} onClick={() => void change(() => RideStore.updateOrderStatus(id, 'accepted'), 'Pesanan diterima.')}>Terima pesanan</Button>
          </div>}
          {accepted && <>
            <ol className="grid gap-2 text-sm" aria-label="Konfirmasi kedatangan">
              <li className="flex gap-2"><VehicleIcon className="h-4 w-4 text-rose-700" />{order.driver_arrived_at ? 'Pengemudi sudah tiba' : 'Menunggu pengemudi tiba'}</li>
              <li className="flex gap-2"><Ticket className="h-4 w-4 text-rose-700" />{order.passenger_ready_at ? 'Penumpang siap di titik jemput' : 'Menunggu penumpang siap'}</li>
            </ol>
            {!confirmed && !order.ride_started_at && <Button disabled={busy} onClick={() => void change(() => RideStore.confirmPickup(id), 'Status dibagikan.')}>
              {driver ? 'Saya sudah tiba' : 'Saya siap dijemput'}
            </Button>}
            {driver && order.driver_arrived_at && !order.ride_started_at && <Button disabled={busy} onClick={() => void change(() => RideStore.startRide(id), 'Perjalanan dimulai.')}>Mulai perjalanan</Button>}
            {driver && order.ride_started_at && <Button disabled={busy} onClick={() => setFinish(true)}>Selesaikan perjalanan</Button>}
            <div className="rounded-xl border border-border bg-background p-3">
              <strong className="flex items-center gap-2 text-sm"><Radio className="h-4 w-4 text-rose-700" /> Posisi langsung</strong>
              <p className="my-2 text-xs text-slate-700">{partnerLive ? (driver ? 'Posisi penumpang tampil di peta.' : 'Ikon kendaraan menampilkan posisi pengemudi.')
                : driver ? 'Penumpang belum membagikan posisi.' : 'Posisi pengemudi belum tersedia.'} Pembagian posisi aktif saat halaman ini terlihat.</p>
              <Button size="sm" variant="outline" className="bg-white" onClick={tracking.sharing ? tracking.stop : tracking.start}>
                <Crosshair className="mr-1 h-4 w-4" />{tracking.sharing ? 'Berhenti berbagi' : driver && !order.driver_arrived_at ? 'Mulai menuju jemput' : 'Bagikan posisi saya'}
              </Button>
              {(tracking.sending || (tracking.sharing && hasOwnMarker) || tracking.message) && <p className="mt-2 text-xs text-slate-700" role="status">
                {tracking.message || (tracking.sending ? 'Meminta posisi GPS…' : 'Posisi kamu sedang dibagikan.')}
              </p>}
              {!connected && <p className="mt-2 text-xs text-slate-600">Koneksi langsung terputus. Status diperbarui berkala.</p>}
            </div>
          </>}
          <RatingAction order={order} recipientName={partner?.display_name ?? (driver ? 'penumpang' : 'pengemudi')} onSuccess={reload} />
          <BookingReport bookingId={id} userId={userId} targetName={partner?.display_name ?? (driver ? 'penumpang pada pesanan ini' : 'pengemudi pada pesanan ini')} />
          {problem && <p className="text-xs text-rose-700" role="alert">{problem}</p>}
        </section>
      </div>
      {finish && <Dialog isOpen title="Selesaikan perjalanan?" description="Pelacakan posisi akan berhenti dan penumpang dapat memberi ulasan."
        onClose={() => { if (!busy) setFinish(false); }}>
        <div className="flex justify-end gap-2">
          <Button variant="outline" disabled={busy} onClick={() => setFinish(false)}>Kembali</Button>
          <Button disabled={busy} onClick={async () => {
            if (await change(() => RideStore.updateOrderStatus(id, 'completed'), 'Perjalanan selesai.')) {
              tracking.stop();
              setFinish(false);
            }
          }}>Selesaikan</Button>
        </div>
      </Dialog>}
    </div>
  );
}

function directions(point: MapPoint | null, label: string) {
  const target = point ? point.lat + ',' + point.lng : label + ', Bandung';
  return 'https://www.google.com/maps/dir/?' + new URLSearchParams({ api: '1', destination: target });
}

export default function BookingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { user, isLoading } = useAuth();
  if (isLoading) return <p role="status">Memuat akun…</p>;
  if (!user) return <section className="surface-panel p-6"><h1 className="page-title">Jemputan</h1>
    <p className="mt-2 text-sm text-slate-600">Masuk dengan akun yang terhubung dengan pesanan.</p>
    <Link href={'/login?next=' + encodeURIComponent('/bookings/' + id)} className={buttonVariants({ className: 'mt-4' })}>Masuk</Link>
  </section>;
  return <Coordination key={id + ':' + user.id} id={id} userId={user.id} />;
}
