'use client';

import { useId, useState } from 'react';
import { MapPin, X } from 'lucide-react';
import { findPlaceSuggestions, type PickupPoint } from '@/lib/map-places';

interface LocationFieldProps {
  label: string;
  name?: string;
  placeholder: string;
  value: string;
  selected?: boolean;
  stop: 'A' | 'B';
  required?: boolean;
  onFocus?: () => void;
  onChange: (value: string) => void;
  onSelect: (point: PickupPoint) => void;
}

export function LocationField({ label, name, placeholder, value, selected, stop, required, onFocus, onChange, onSelect }: LocationFieldProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(-1);
  const options = open ? findPlaceSuggestions(value) : [];

  function choose(point: PickupPoint) {
    onSelect(point);
    setOpen(false);
    setIndex(-1);
  }

  return <div className="location-field" onBlur={(event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) { setOpen(false); setIndex(-1); }
  }}>
    <div className="location-input-row">
      <span className={'stop-letter stop-letter-' + stop.toLowerCase()} aria-hidden>{stop}</span>
      <div className="min-w-0 flex-1">
        <label className="location-label" htmlFor={id}>{label}</label>
        <input id={id} name={name} required={required} value={value} placeholder={placeholder} maxLength={160} autoComplete="off"
          role="combobox" aria-autocomplete="list" aria-expanded={Boolean(options.length)} aria-controls={options.length ? id + '-places' : undefined}
          aria-activedescendant={options[index] ? id + '-' + index : undefined}
          onFocus={() => { onFocus?.(); setOpen(true); }}
          onChange={(event) => { onChange(event.target.value); setOpen(true); setIndex(-1); }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') { setOpen(false); setIndex(-1); return; }
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault();
              setOpen(true);
              setIndex((active) => Math.max(0, Math.min(options.length - 1, active + (event.key === 'ArrowDown' ? 1 : -1))));
            }
            if (event.key === 'Enter' && options[index]) { event.preventDefault(); choose(options[index].point); }
          }} />
      </div>
      {value && <button type="button" className="location-clear" aria-label={'Kosongkan kolom ' + stop}
        onClick={() => { onChange(''); setOpen(false); setIndex(-1); }}><X size={16} /></button>}
    </div>
    {options.length > 0 && <ul id={id + '-places'} className="location-options" role="listbox" aria-label={'Saran tempat ' + stop}>
      {options.map(({ point, area }, i) => <li key={point.label} id={id + '-' + i} role="option" aria-selected={i === index}
        onMouseDown={(event) => event.preventDefault()} onClick={() => choose(point)}>
        <MapPin size={17} aria-hidden /><span><strong>{point.label}</strong><small>{area}</small></span>
      </li>)}
    </ul>}
    {open && value.trim().length >= 2 && !options.length && !selected &&
      <p className="location-options px-3 py-2 text-xs text-slate-600" role="status">Tempat belum ada di daftar. Kamu bisa menentukan pin di peta.</p>}
  </div>;
}
