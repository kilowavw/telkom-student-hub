'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowRight, CarFront, Crosshair, MapPin, Route, Search, ShieldCheck } from 'lucide-react';
import { RideMap } from '@/components/rides/ride-map';
import { RideCard } from '@/components/rides/ride-card';
import { BookingDialog } from '@/components/rides/booking-dialog';
import { useAuth } from '@/lib/auth-context';
import type { ServiceListing, ServiceOrder } from '@/types/database';
import { RideStore } from '@/lib/services/ride-store';
import { exactPlace, mapPoint } from '@/lib/map-places';
import { Button } from '@/components/ui/button';
import { useRideListings } from '@/lib/services/use-ride-listings';
import { useRideOrderUpdates } from '@/lib/services/ride-order-updates';
import { RouteFields, useRoutePicker } from '@/components/rides/route-picker';
import { canDrive, canRequest } from '@/lib/ride-roles';

export default function HomePage() {
  const { listings, status, reload } = useRideListings();
  const { user } = useAuth();
  const route = useRoutePicker();
  const { revision } = useRideOrderUpdates();
  const [selected, setSelected] = useState<ServiceListing | null>(null);
  const [currentBooking, setCurrentBooking] = useState<{ userId: string; order: ServiceOrder | null } | null>(null);
  const userId = user?.id;
  const activeBooking = currentBooking?.userId === userId ? currentBooking?.order : null;
  const preview = listings[0];
  const hasDraft = Boolean(route.origin.trim() || route.destination.trim());
  const mapOrigin = hasDraft ? route.pickup?.label : activeBooking?.pickup_label ?? preview?.origin;
  const originPin = hasDraft ? route.pickup : mapPoint(activeBooking?.pickup_lat, activeBooking?.pickup_lng) ?? mapPoint(preview?.origin_lat, preview?.origin_lng);
  const mapDestination = hasDraft ? route.dropoff?.label : activeBooking?.listing?.destination ?? preview?.destination;
  const destinationPin = hasDraft ? route.dropoff : mapPoint(
    (activeBooking?.listing ?? preview)?.destination_lat, (activeBooking?.listing ?? preview)?.destination_lng,
  );
  const draft = new URLSearchParams();
  if (route.pickup && exactPlace(route.pickup.label)) draft.set('origin', route.pickup.label);
  if (route.dropoff && exactPlace(route.dropoff.label)) draft.set('destination', route.dropoff.label);
  const requestUrl = '/requests/new' + (draft.size ? '?' + draft : '');
  const allowBooking = !user || canRequest(user);

  useEffect(() => {
    if (!userId) return;
    let alive = true;
    void RideStore.getCurrentBooking().then((order) => { if (alive) setCurrentBooking({ userId, order }); }).catch(() => {});
    return () => { alive = false; };
  }, [userId, revision]);
  return (
    <>
      <section className="home-trip" aria-labelledby="ride-home-title">
        <div className="home-trip-panel">
          <div className="mb-3 flex items-center gap-1.5 text-xs font-bold text-rose-800"><MapPin size={15} aria-hidden /> Telkom University, Bandung</div>
          <h1 id="ride-home-title" className="page-title">{user?.is_admin ? 'Panel perjalanan' : canDrive(user) && !canRequest(user) ? 'Siap berkendara?' : 'Mau ke mana?'}</h1>
          {allowBooking ? <form action="/search" className="mt-5 grid gap-3">
            <RouteFields route={route} required={false} />
            <Button type="submit" size="lg" className="w-full justify-between gap-2 px-4"><Search size={19} aria-hidden /><span className="flex-1 text-left">Cari tumpangan</span><ArrowRight size={19} aria-hidden /></Button>
          </form> : <p className="mt-3 text-sm text-slate-600">{user?.is_admin
            ? 'Tinjau laporan pengguna dan kelola perjalanan yang tercatat.'
            : 'Pilih permintaan jemput, lihat rutenya, dan ajukan tarifmu.'}</p>}
          <div className="home-trip-actions">
            {allowBooking && <Link href={requestUrl}><span className="home-action-icon"><Route size={20} aria-hidden /></span><span><strong>Buat rute</strong><small>Terima tawaran</small></span></Link>}
            {allowBooking && <Link href="/search?near=1"><span className="home-action-icon"><Crosshair size={20} aria-hidden /></span><span><strong>Di sekitar</strong><small>Gunakan GPS</small></span></Link>}
            {canDrive(user) && !allowBooking && <Link href="/requests"><span className="home-action-icon"><Route size={20} aria-hidden /></span><span><strong>Cari penumpang</strong><small>Lihat permintaan</small></span></Link>}
            {(!user || canDrive(user)) && <Link href="/rides/create"><span className="home-action-icon"><CarFront size={20} aria-hidden /></span><span><strong>Beri tebengan</strong><small>Bagikan kursi</small></span></Link>}
            {user?.is_admin && <Link href="/admin"><span className="home-action-icon"><ShieldCheck size={20} aria-hidden /></span><span><strong>Moderasi</strong><small>Tinjau laporan</small></span></Link>}
          </div>
          {activeBooking && <Link href={'/bookings/' + activeBooking.id} className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-rose-50 px-3 py-2.5 text-sm font-bold text-rose-800 hover:bg-rose-100">{activeBooking.status === 'accepted' ? 'Lanjutkan jemputan' : 'Lihat permintaan aktif'} <ArrowRight size={16} aria-hidden /></Link>}
        </div>
        <div className="home-trip-map">
          <RideMap origin={mapOrigin} originPoint={originPin} destination={mapDestination}
            destinationPoint={destinationPin} localRoutingOnly={hasDraft || Boolean(activeBooking)}
            pinLabel={hasDraft ? 'Rute pilihanmu' : activeBooking ? 'Perjalanan aktif' : 'Peta sekitar kampus'} className="h-full rounded-none border-0" />
        </div>
      </section>

      <section className="section-group" aria-labelledby="upcoming">
        <div className="section-heading border-b border-border pb-4">
          <h2 id="upcoming" className="section-title">Tumpangan berikutnya</h2>
          <Link href="/search" className="flex shrink-0 items-center gap-1 rounded-md pt-1 text-sm font-bold text-rose-700 hover:underline">Lihat semua <ArrowRight className="h-4 w-4" /></Link>
        </div>
        {status === 'loading' && <p className="py-5 text-sm text-slate-600" role="status">Memuat tumpangan…</p>}
        {status === 'error' && <p className="py-5 text-sm" role="alert">Tumpangan gagal dimuat. <button type="button" className="font-semibold text-rose-700 underline" onClick={reload}>Muat ulang</button></p>}
        {status === 'ready' && !listings.length && <p className="py-5 text-sm text-slate-600">Belum ada keberangkatan yang diumumkan. {allowBooking && <Link href={requestUrl} className="font-semibold text-rose-700 underline">Buat rute sendiri</Link>}</p>}
        {status === 'ready' && listings.length > 0 && <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,19rem),1fr))] gap-4">{listings.slice(0, 3).map((ride) => <RideCard key={ride.id} ride={ride} onBookClick={allowBooking && user?.id !== ride.provider_id ? setSelected : undefined} />)}</div>}
      </section>
      {selected && allowBooking && <BookingDialog key={selected.id} ride={selected} initialPickup={route.pickup} isOpen onClose={() => setSelected(null)} onSuccess={reload} />}
    </>
  );
}
