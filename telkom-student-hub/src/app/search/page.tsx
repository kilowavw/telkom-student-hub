'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CarFront, Crosshair, MapPin } from 'lucide-react';
import { RideSearch, CLEAR_FILTERS } from '@/components/rides/ride-search';
import { RideCard } from '@/components/rides/ride-card';
import { BookingDialog } from '@/components/rides/booking-dialog';
import { PickupPinEditor } from '@/components/rides/pickup-pin-editor';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import type { ServiceListing } from '@/types/database';
import { filterRides } from '@/lib/services/ride-store';
import { useRideListings } from '@/lib/services/use-ride-listings';
import { useAuth } from '@/lib/auth-context';
import { useDeviceLocation } from '@/lib/use-device-location';
import { exactPlace, mapDistanceMeters, mapPoint, MAX_PICKUP_GPS_ACCURACY_M, type PickupPoint } from '@/lib/map-places';
import { canRequest } from '@/lib/ride-roles';

function SearchWorkspace({ from, to, near }: { from: string; to: string; near: boolean }) {
  const { user } = useAuth();
  const allowBooking = !user || canRequest(user);
  const { point, locate, error, loading } = useDeviceLocation(near ? 'request' : user && !from ? 'granted' : false);
  const [scope, setScope] = useState<'default' | 'near' | 'pin' | 'all'>('default');
  const [manualPin, setManualPin] = useState<PickupPoint | null>(null);
  const [choosingPin, setChoosingPin] = useState(false);
  const [radius, setRadius] = useState(3);
  const initialFilters = { ...CLEAR_FILTERS, origin: from, destination: to };
  const [filters, setFilters] = useState(initialFilters);
  const [selected, setSelected] = useState<ServiceListing | null>(null);
  const accurateGps = point && point.accuracy <= MAX_PICKUP_GPS_ACCURACY_M ? point : null;
  const isNearby = scope === 'near' || (scope === 'default' && (near || (!!accurateGps && !filters.origin)));
  const chosenPin = scope === 'pin' ? manualPin : null;
  const position = chosenPin ?? (isNearby ? accurateGps : null);
  const { listings, status, reload } = useRideListings(position, radius);
  const matches = filterRides(listings, chosenPin ? { ...filters, origin: '' } : filters)
    .filter((ride) => filters.maxPrice === undefined || ride.price <= filters.maxPrice)
    .map((ride) => {
      const pickup = mapPoint(ride.origin_lat, ride.origin_lng);
      return { ride, distance: position && pickup ? mapDistanceMeters(position, pickup) : undefined };
    })
    .sort((a, b) => (a.distance ?? Number.MAX_SAFE_INTEGER) - (b.distance ?? Number.MAX_SAFE_INTEGER));
  const finding = isNearby && !accurateGps && loading;
  const radiusHint = error || (point ? `Akurasi GPS ±${Math.round(point.accuracy)} m. Pilih pin agar pusat pencarian lebih tepat.` : '');

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <header><h1 className="page-title">Cari tumpangan</h1></header>
      <section className="surface-panel grid gap-3 p-3 sm:p-4" aria-label="Lingkup pencarian">
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant={isNearby ? 'default' : 'outline'} aria-pressed={isNearby} onClick={() => {
            setScope('near');
            if (!accurateGps && !loading) void locate();
          }}><Crosshair className="mr-1.5 h-4 w-4" /> Sekitar saya</Button>
          <Button size="sm" variant={chosenPin ? 'default' : 'outline'} aria-pressed={Boolean(chosenPin)} onClick={() => setChoosingPin(true)}>
            <MapPin className="mr-1.5 h-4 w-4" aria-hidden />{chosenPin ? 'Ubah pin pencarian' : 'Pilih pin pencarian'}
          </Button>
          <Button size="sm" variant={!isNearby && !chosenPin ? 'default' : 'outline'} aria-pressed={!isNearby && !chosenPin} onClick={() => setScope('all')}>Semua tumpangan</Button>
          {position && <div className="ml-auto flex items-center gap-2 text-sm"><Label htmlFor="near-radius">Radius</Label>
            <select id="near-radius" className="field-select w-auto min-h-9 py-1" value={radius} onChange={(event) => setRadius(Number(event.target.value))}>
              {[1, 3, 5, 10].map((km) => <option key={km} value={km}>{km} km</option>)}
            </select>
          </div>}
        </div>
        {finding && <p className="text-sm text-slate-600" role="status">Mencari lokasi perangkat…</p>}
        {isNearby && !accurateGps && !finding && radiusHint && <p className="text-sm text-rose-800" role="status">{radiusHint} Hasil sementara mengikuti filter pencarian.</p>}
        {isNearby && accurateGps && <p className="text-xs text-slate-600">Diurutkan dari titik jemput terdekat. Akurasi GPS ±{Math.round(accurateGps.accuracy)} m.</p>}
      </section>
      <RideSearch initial={initialFilters} onSearch={setFilters} originLabel={chosenPin?.label} />
      <section aria-labelledby="result-title">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="result-title" className="section-title">{position ? 'Tumpangan terdekat' : 'Pilih tumpangan'}</h2>
          {status === 'ready' && !finding && <p className="text-sm text-slate-600" aria-live="polite">{matches.length} tumpangan</p>}
        </div>
        {(status === 'loading' || finding) && <p role="status" className="surface-panel p-5 text-sm">Memuat tumpangan…</p>}
        {status === 'error' && !finding && <p role="alert" className="surface-panel p-5 text-sm">Tumpangan gagal dimuat. <button type="button" onClick={reload} className="font-semibold text-rose-700 underline">Coba lagi</button></p>}
        {status === 'ready' && !finding && !matches.length && <div className="surface-panel p-6">
          <CarFront className="mb-2 h-6 w-6 text-rose-700" />
          <h3 className="font-bold">Belum ada hasil</h3>
          <p className="mt-1 text-sm text-slate-600">{position ? 'Perluas radius atau ubah pencarian.' : 'Ubah titik jemput, tujuan, atau pilihan filter.'}</p>
          {allowBooking && <Link href={'/requests/new?' + new URLSearchParams({ origin: filters.origin, destination: filters.destination })}
            className="mt-3 inline-block text-sm font-bold text-rose-800 underline">Buat rute dan terima tawaran</Link>}
        </div>}
        {status === 'ready' && !finding && <div className="grid gap-4 md:grid-cols-2">
          {matches.map(({ ride, distance }) => <RideCard key={ride.id} ride={ride} pickupDistance={distance}
            onBookClick={allowBooking && user?.id !== ride.provider_id ? setSelected : undefined} />)}
        </div>}
      </section>
      {choosingPin && <Dialog isOpen title="Tentukan titik pencarian" description="Ketuk peta untuk mencari tumpangan dalam radius dari titik jemputmu."
        onClose={() => setChoosingPin(false)}>
        <PickupPinEditor initial={manualPin ?? (accurateGps ? { ...accurateGps, label: 'Lokasi saya' } : null)}
          onCancel={() => setChoosingPin(false)} confirmLabel="Cari dari pin ini" onConfirm={(pin) => {
            setManualPin(pin);
            setScope('pin');
            setChoosingPin(false);
          }} />
      </Dialog>}
      {selected && allowBooking && <BookingDialog key={selected.id} ride={selected} initialPickup={chosenPin ?? exactPlace(filters.origin)} isOpen onClose={() => setSelected(null)} onSuccess={reload} />}
    </div>
  );
}

function SearchFromQuery() {
  const params = useSearchParams();
  const from = (params.get('origin') ?? '').slice(0, 160);
  const to = (params.get('destination') ?? '').slice(0, 160);
  const near = params.get('near') === '1';
  return <SearchWorkspace key={from + '|' + to + '|' + near} from={from} to={to} near={near} />;
}

export default function SearchPage() {
  return <Suspense fallback={<p role="status">Memuat pencarian…</p>}><SearchFromQuery /></Suspense>;
}
