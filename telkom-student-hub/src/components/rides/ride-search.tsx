'use client';

import { useState } from 'react';
import { ChevronDown, Search, SlidersHorizontal } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { bandungDate, GENDER_OPTIONS } from '@/lib/ride-options';

export interface SearchFilters {
  origin: string;
  destination: string;
  date: string;
  gender: string;
  maxPrice?: number;
}

export const CLEAR_FILTERS: SearchFilters = { origin: '', destination: '', date: '', gender: '' };

export function RideSearch({ onSearch, initial = CLEAR_FILTERS, originLabel }: {
  onSearch: (filters: SearchFilters) => void; initial?: SearchFilters; originLabel?: string;
}) {
  const [filters, setFilters] = useState<SearchFilters>(initial);
  return (
    <form onSubmit={(event) => { event.preventDefault(); onSearch(filters); }} className="surface-panel grid gap-3 p-4 sm:p-5">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="search-origin" className="flex items-center gap-2"><span className="stop-letter stop-letter-a" aria-hidden>A</span> Titik jemput</Label>
          <Input id="search-origin" placeholder="Mis. Sukabirus" className="mt-1 bg-white" value={originLabel ?? filters.origin} readOnly={Boolean(originLabel)} maxLength={160}
            onChange={(event) => setFilters({ ...filters, origin: event.target.value })} />
        </div>
        <div>
          <Label htmlFor="search-destination" className="flex items-center gap-2"><span className="stop-letter stop-letter-b" aria-hidden>B</span> Tujuan</Label>
          <Input id="search-destination" className="mt-1 bg-white" placeholder="Mis. Telkom University" value={filters.destination} maxLength={160}
            onChange={(event) => setFilters({ ...filters, destination: event.target.value })} />
        </div>
      </div>
      <details className="group rounded-lg border border-border bg-white px-3">
        <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 text-sm font-semibold [&::-webkit-details-marker]:hidden">
          <SlidersHorizontal className="h-4 w-4 text-rose-700" /> Filter tumpangan
          <ChevronDown className="ml-auto h-4 w-4 group-open:rotate-180" />
        </summary>
        <div className="grid gap-3 border-t border-border pt-2 pb-3 sm:grid-cols-3">
          <div className="min-w-0">
            <Label htmlFor="search-date">Tanggal (WIB)</Label>
            <Input id="search-date" className="mt-1 min-w-0 bg-white" type="date" min={bandungDate()} value={filters.date}
              onChange={(event) => setFilters({ ...filters, date: event.target.value })} />
          </div>
          <div>
            <Label htmlFor="search-gender">Gender pengemudi</Label>
            <select id="search-gender" className="field-select mt-1 text-sm" value={filters.gender} onChange={(event) => setFilters({ ...filters, gender: event.target.value })}>
              <option value="">Semua</option>
              {GENDER_OPTIONS.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
          <div>
            <Label htmlFor="search-price">Harga maks. (Rp)</Label>
            <Input id="search-price" className="mt-1 bg-white" type="number" min={0} placeholder="Semua harga" value={filters.maxPrice ?? ''}
              onChange={(event) => setFilters({ ...filters, maxPrice: event.target.value === '' ? undefined : event.target.valueAsNumber })} />
          </div>
        </div>
      </details>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" className="gap-2"><Search className="h-4 w-4" /> Cari tumpangan</Button>
        <Button type="button" variant="ghost" onClick={() => { setFilters(CLEAR_FILTERS); onSearch(CLEAR_FILTERS); }}>Reset</Button>
      </div>
    </form>
  );
}
