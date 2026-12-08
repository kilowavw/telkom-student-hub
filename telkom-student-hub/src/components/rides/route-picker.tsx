'use client';

import { useState } from 'react';
import { LocationField } from '@/components/rides/location-field';
import { RideMap } from '@/components/rides/ride-map';
import { Button } from '@/components/ui/button';
import { exactPlace, type PickupPoint } from '@/lib/map-places';

export function useRoutePicker(initialOrigin = '', initialDestination = '') {
  const [origin, setOrigin] = useState(initialOrigin);
  const [destination, setDestination] = useState(initialDestination);
  const [pickup, setPickup] = useState(() => exactPlace(initialOrigin));
  const [dropoff, setDropoff] = useState(() => exactPlace(initialDestination));
  const [target, setTarget] = useState<'origin' | 'destination'>('origin');

  function choosePickup(point: PickupPoint) {
    setOrigin(point.label);
    setPickup(point);
    setTarget('destination');
  }

  function chooseDropoff(point: PickupPoint) {
    setDestination(point.label);
    setDropoff(point);
  }

  return {
    origin, destination, pickup: pickup ?? exactPlace(origin), dropoff: dropoff ?? exactPlace(destination),
    target, setTarget, choosePickup, chooseDropoff,
    editOrigin: (value: string) => { setOrigin(value); setPickup(null); },
    editDestination: (value: string) => { setDestination(value); setDropoff(null); },
  };
}

type RoutePicker = ReturnType<typeof useRoutePicker>;

export function RouteFields({ route, required = true }: { route: RoutePicker; required?: boolean }) {
  return <div className="grid gap-2">
    <LocationField name="origin" label="Titik jemput" stop="A" placeholder="Cari tempat atau alamat" value={route.origin} required={required}
      selected={!!route.pickup} onFocus={() => route.setTarget('origin')} onChange={route.editOrigin} onSelect={route.choosePickup} />
    <LocationField name="destination" label="Tujuan" stop="B" placeholder="Mau turun di mana?" value={route.destination} required={required}
      selected={!!route.dropoff} onFocus={() => route.setTarget('destination')} onChange={route.editDestination} onSelect={route.chooseDropoff} />
  </div>;
}

export function RoutePickerMap({ route, className = 'h-72 sm:h-[26rem]' }: { route: RoutePicker; className?: string }) {
  return <div className="space-y-2">
    <div className="flex flex-wrap items-center gap-2" aria-label="Pilih pin yang akan dipindah">
      <Button type="button" size="sm" variant={route.target === 'origin' ? 'default' : 'outline'}
        aria-pressed={route.target === 'origin'} onClick={() => route.setTarget('origin')}>Pin A · Jemput</Button>
      <Button type="button" size="sm" variant={route.target === 'destination' ? 'default' : 'outline'}
        aria-pressed={route.target === 'destination'} onClick={() => route.setTarget('destination')}>Pin B · Tujuan</Button>
    </div>
    <RideMap origin={route.pickup?.label} destination={route.dropoff?.label} originPoint={route.pickup} destinationPoint={route.dropoff}
      activeTarget={route.target} onSelectPoint={(target, label, point) => {
        if (target === 'origin') route.choosePickup({ ...point, label: route.pickup ? label : route.origin.trim() || label });
        else route.chooseDropoff({ ...point, label: route.dropoff ? label : route.destination.trim() || label });
      }} className={className} />
  </div>;
}
