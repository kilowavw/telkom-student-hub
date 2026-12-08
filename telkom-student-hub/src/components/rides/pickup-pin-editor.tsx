'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { exactPlace, type PickupPoint } from '@/lib/map-places';
import { LocationField } from '@/components/rides/location-field';
import { RideMap } from './ride-map';

export function PickupPinEditor({ initial, onCancel, onConfirm, confirmLabel = 'Gunakan titik ini' }: {
  initial: PickupPoint | null;
  onCancel: () => void;
  onConfirm: (point: PickupPoint) => void;
  confirmLabel?: string;
}) {
  const [draft, setDraft] = useState(initial);
  const [query, setQuery] = useState(initial?.label ?? '');
  const [manual, setManual] = useState(false);
  const label = draft?.label.trim();

  return <div className="grid gap-3">
    <LocationField label="Nama tempat atau patokan" stop="A" placeholder="Mis. Gerbang 3 Telkom University" value={query} selected={!!draft}
      onChange={(value) => { setQuery(value); setDraft(exactPlace(value) ?? (manual && draft ? { ...draft, label: value } : null)); }}
      onSelect={(point) => { setManual(false); setQuery(point.label); setDraft(point); }} />
    <RideMap origin={draft?.label} originPoint={draft} onSelectPoint={(_target, coordinates, point) => {
      const next = query.trim() && !draft ? query.trim() : coordinates;
      setManual(true);
      setQuery(next);
      setDraft({ ...point, label: next });
    }} pinLabel="Pilih titik jemput" className="h-64 sm:h-80" />
    <div className="flex justify-end gap-2">
      <Button type="button" variant="outline" onClick={onCancel}>Kembali</Button>
      <Button type="button" disabled={!label} onClick={() => { if (draft && label) onConfirm({ ...draft, label }); }}>{confirmLabel}</Button>
    </div>
  </div>;
}
