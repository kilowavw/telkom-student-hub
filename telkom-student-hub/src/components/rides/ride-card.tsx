'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ArrowUpRight, Car, Clock, Motorbike, ShieldCheck, Star } from 'lucide-react';
import type { ServiceListing } from '@/types/database';
import { Avatar } from '@/components/ui/avatar';
import { Button, buttonVariants } from '@/components/ui/button';
import { formatDateTime, formatRupiah } from '@/lib/utils';
import { activeRide } from '@/lib/services/ride-store';
import { genderLabel } from '@/lib/ride-options';
import { knownPoint, mapPoint } from '@/lib/map-places';
import { Dialog } from '@/components/ui/dialog';
import { RideMap } from './ride-map';
import { RideRoutePreview } from './ride-route-preview';

interface RideCardProps {
  ride: ServiceListing;
  onBookClick?: (ride: ServiceListing) => void;
  pickupDistance?: number;
}

export function RideCard({ ride, onBookClick, pickupDistance }: RideCardProps) {
  const [mapOpen, setMapOpen] = useState(false);
  const from = mapPoint(ride.origin_lat, ride.origin_lng) ?? knownPoint(ride.origin);
  const to = mapPoint(ride.destination_lat, ride.destination_lng) ?? knownPoint(ride.destination);
  const available = activeRide(ride) && ride.available_capacity > 0;
  const VehicleIcon = ride.vehicle?.type === 'Motor' ? Motorbike : Car;
  return (
    <article className="ride-summary">
      <div className="ride-summary-header">
        <div className="flex min-w-0 items-center gap-2">
          <Avatar src={ride.provider?.avatar_url} fallback={ride.provider?.display_name} size="sm" />
          <div className="min-w-0">
            <p className="flex items-center gap-1 text-sm font-bold"><span className="truncate">{ride.provider?.display_name ?? 'Pengemudi'}</span>
              {ride.provider?.student_verified && <ShieldCheck className="h-4 w-4 shrink-0 text-rose-700" aria-label="Mahasiswa terverifikasi" />}
            </p>
            <p className="flex items-center gap-1 text-xs text-slate-600">
              {ride.provider?.rating_count ? <><Star className="h-3.5 w-3.5 text-rose-700" /> {Number(ride.provider.rating_average).toFixed(1)} · {ride.provider.rating_count} ulasan</> : 'Belum ada ulasan'}
              {ride.provider?.gender && <span> · {genderLabel(ride.provider.gender)}</span>}
            </p>
          </div>
        </div>
        <p className="shrink-0 text-right"><strong className="block text-rose-700">{formatRupiah(ride.price)}</strong><span className="text-xs text-slate-600">per kursi</span></p>
      </div>
      <RideRoutePreview from={from} to={to} origin={ride.origin} destination={ride.destination} onExpand={() => setMapOpen(true)} />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 pt-3 text-xs font-medium text-slate-700">
        <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> {formatDateTime(ride.scheduled_at)} WIB</span>
        {ride.vehicle && <span className="inline-flex items-center gap-1"><VehicleIcon className="h-3.5 w-3.5" />{ride.vehicle.type}</span>}
        <span className="ml-auto font-bold text-rose-700">{available ? ride.available_capacity + ' kursi' : 'Penuh'}</span>
      </div>
      {(pickupDistance !== undefined || ride.is_sample || (ride.passenger_preference && ride.passenger_preference !== 'any')) &&
        <div className="flex flex-wrap gap-1.5 px-4 pt-2 text-xs">
          {pickupDistance !== undefined && <span className="status-chip">{pickupDistance < 1000 ? Math.round(pickupDistance) + ' m' : (pickupDistance / 1000).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' km'} ke titik pengemudi</span>}
          {ride.passenger_preference && ride.passenger_preference !== 'any' && <span className="status-chip">Penumpang: {genderLabel(ride.passenger_preference)}</span>}
          {ride.is_sample && <span className="status-chip">Contoh pilot</span>}
        </div>}
      <div className="flex flex-wrap items-center justify-end gap-2 p-4">
        <Link href={'/rides/' + ride.id} className={buttonVariants({ size: 'sm', variant: 'outline', className: onBookClick ? 'gap-1 bg-white' : 'w-full justify-between gap-1 bg-white' })}>Detail <ArrowUpRight className="h-4 w-4" /></Link>
        {onBookClick && available && <Button size="sm" onClick={() => onBookClick(ride)}>Pilih tumpangan</Button>}
      </div>
      {mapOpen && <Dialog isOpen onClose={() => setMapOpen(false)} title="Peta perjalanan" description={ride.origin + ' → ' + ride.destination}>
        <RideMap origin={ride.origin} destination={ride.destination} originPoint={from} destinationPoint={to} className="h-72 sm:h-80" />
      </Dialog>}
    </article>
  );
}
