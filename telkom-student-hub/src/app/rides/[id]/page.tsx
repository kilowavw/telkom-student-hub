'use client';

import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, ArrowUpRight, Bike, Car, Clock, Flag, MapPin, Share2, ShieldCheck, Star } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/lib/auth-context';
import { mapPoint } from '@/lib/map-places';
import { genderLabel } from '@/lib/ride-options';
import { activeRide, RideStore } from '@/lib/services/ride-store';
import { formatRupiah, formatDateTime } from '@/lib/utils';
import type { ServiceListing } from '@/types/database';
import { BookingDialog } from '@/components/rides/booking-dialog';
import { canRequest } from '@/lib/ride-roles';
import { ReportDialog } from '@/components/reports/report-dialog';
import { RideMap } from '@/components/rides/ride-map';
import { Avatar } from '@/components/ui/avatar';
import { Button, buttonVariants } from '@/components/ui/button';

export default function RideDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const search = useSearchParams();
  const { user, isLoading } = useAuth();
  const userId = user?.id;
  const [load, setLoad] = useState<{ id: string; ride?: ServiceListing | null; failed?: boolean } | null>(null);
  const [book, setBook] = useState<boolean | null>(null);
  const [report, setReport] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (isLoading) return;
    let active = true;
    void RideStore.getListingById(id).then((ride) => { if (active) setLoad({ id, ride }); })
      .catch(() => { if (active) setLoad({ id, failed: true }); });
    return () => { active = false; };
  }, [id, isLoading, userId, revision]);

  if (isLoading || !load || load.id !== id) return <p role="status">Memuat detail perjalanan…</p>;
  if (!load.ride) return <div className="surface-panel p-6">
    <h1 className="page-title">{load.failed ? 'Detail gagal dimuat' : 'Perjalanan tidak tersedia'}</h1>
    {load.failed && <button type="button" className="mt-3 text-sm font-semibold text-rose-700 underline" onClick={() => setRevision(revision + 1)}>Coba lagi</button>}
    <Link href="/search" className={buttonVariants({ variant: 'outline', className: 'mt-4' })}>Cari tumpangan</Link>
  </div>;

  const ride = load.ride;
  const owner = userId === ride.provider_id;
  const available = activeRide(ride) && ride.available_capacity > 0 && !ride.is_request_match;
  const allowBooking = !user || canRequest(user);
  const showBooking = allowBooking && !owner && available && (book ?? Boolean(user && search.get('book') === '1'));
  const pickup = mapPoint(ride.origin_lat, ride.origin_lng);
  const destination = mapPoint(ride.destination_lat, ride.destination_lng);
  const navigate = new URLSearchParams({
    api: '1', origin: pickup ? pickup.lat + ',' + pickup.lng : ride.origin + ', Bandung',
    destination: destination ? destination.lat + ',' + destination.lng : ride.destination + ', Bandung',
  });
  const VehicleIcon = ride.vehicle?.type === 'Motor' ? Bike : Car;

  async function share() {
    try {
      const url = window.location.origin + '/rides/' + ride.id;
      if (navigator.share) await navigator.share({ title: ride.title, url });
      else {
        await navigator.clipboard.writeText(url);
        toast.success('Tautan disalin.');
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) toast.error('Tautan gagal dibagikan.');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-2">
        <Link href="/search" className="flex items-center gap-2 rounded-md text-sm font-bold text-rose-700 hover:underline"><ArrowLeft className="h-4 w-4" />Cari tumpangan</Link>
        <Button variant="outline" onClick={() => void share()}><Share2 className="mr-2 h-4 w-4" />Bagikan</Button>
      </div>
      <header><h1 className="page-title break-words">{ride.title}</h1><p className="mt-2 flex items-center gap-2 text-sm text-slate-600"><Clock className="h-4 w-4" />{formatDateTime(ride.scheduled_at)} WIB</p></header>
      <div className="grid items-start gap-5 lg:grid-cols-[1.2fr_.8fr]">
        <section className="surface-panel overflow-hidden" aria-label="Rute perjalanan">
          <RideMap origin={ride.origin} destination={ride.destination} originPoint={pickup} destinationPoint={destination} localRoutingOnly={ride.is_request_match}
            initialTilt className="h-72 rounded-none border-0 sm:h-[26rem]" />
          <div className="grid gap-3 p-4 sm:p-5">
            <div className="grid grid-cols-[1.1rem_1fr] items-center gap-x-2 gap-y-3 text-sm font-bold">
              <span className="route-origin" /><span>{ride.origin}</span>
              <MapPin className="h-4 w-4 text-rose-700" /><span>{ride.destination}</span>
            </div>
            <a href={'https://www.google.com/maps/dir/?' + navigate} target="_blank" rel="noreferrer"
              className="inline-flex w-fit items-center gap-1 text-sm font-semibold text-rose-700 hover:underline">Buka petunjuk arah <ArrowUpRight className="h-4 w-4" /></a>
          </div>
        </section>
        <section className="surface-panel grid gap-4 p-4 sm:p-5" aria-label="Informasi pemesanan">
          <div className="flex items-center gap-2">
            <Avatar size="md" src={ride.provider?.avatar_url} fallback={ride.provider?.display_name} />
            <div><h2 className="flex items-center gap-1 font-bold">{ride.provider?.display_name ?? 'Pengemudi'}
              {ride.provider?.student_verified && <ShieldCheck className="h-4 w-4 text-rose-700" aria-label="Email kampus terverifikasi" />}</h2>
              <p className="flex flex-wrap items-center gap-1 text-xs text-slate-600">{ride.provider?.rating_count
                ? <><Star className="h-3.5 w-3.5 text-rose-700" />{Number(ride.provider.rating_average).toFixed(1)} · {ride.provider.rating_count} ulasan</>
                : 'Belum ada ulasan'}{ride.provider?.gender && ' · ' + genderLabel(ride.provider.gender)}</p>
            </div>
          </div>
          {ride.vehicle && <p className="flex items-center gap-2 border-t border-border pt-3 text-sm"><VehicleIcon className="h-5 w-5 text-rose-700" />
            {[ride.vehicle.type, [ride.vehicle.brand, ride.vehicle.model].join(' ').trim(), ride.vehicle.color].filter(Boolean).join(' · ')}</p>}
          {ride.passenger_preference && ride.passenger_preference !== 'any' && <p className="text-sm text-slate-700">Preferensi penumpang: <strong>{genderLabel(ride.passenger_preference)}</strong></p>}
          {ride.is_sample && <p className="text-sm text-slate-600">Contoh pilot</p>}
          {ride.description && <p className="break-words text-sm text-slate-700">{ride.description}</p>}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
            <p><strong className="text-lg text-rose-700">{formatRupiah(ride.price)}</strong><span className="ml-1 text-xs text-slate-600">per kursi</span></p>
            <span className="status-chip">{available ? ride.available_capacity + ' kursi tersedia'
              : ride.status === 'completed' ? 'Selesai' : ride.status === 'cancelled' ? 'Dibatalkan' : activeRide(ride) ? 'Penuh' : 'Jadwal lewat'}</span>
          </div>
          {owner ? <Link href="/activity?tab=driver" className={buttonVariants()}>Kelola tebengan</Link>
            : allowBooking && !ride.is_request_match && <Button disabled={!available} onClick={() => setBook(true)}>Pesan kursi</Button>}
          {!owner && (user ? <Button variant="ghost" onClick={() => setReport(true)}><Flag className="mr-2 h-4 w-4" />Laporkan masalah</Button>
            : <Link href="/login" className="text-center text-sm font-semibold text-slate-600 hover:underline">Masuk untuk melapor</Link>)}
        </section>
      </div>
      {showBooking && <BookingDialog key={ride.id} ride={ride} isOpen onClose={() => setBook(false)}
        resumeDraft={book === null && user ? search.get('resume') : null} />}
      {report && <ReportDialog isOpen onClose={() => setReport(false)} reportedUserId={ride.provider_id} listingId={ride.id} targetName={ride.provider?.display_name} />}
    </div>
  );
}
