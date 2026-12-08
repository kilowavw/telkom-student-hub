'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowUpRight, Bike, Car, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/lib/auth-context';
import { RideStore } from '@/lib/services/ride-store';
import { bandungDate, GENDER_OPTIONS } from '@/lib/ride-options';
import { mapDistanceMeters } from '@/lib/map-places';
import { canDrive } from '@/lib/ride-roles';
import type { PassengerPreference, Vehicle } from '@/types/database';
import { RouteFields, RoutePickerMap, useRoutePicker } from '@/components/rides/route-picker';
import { VehicleModal } from '@/components/rides/vehicle-modal';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button, buttonVariants } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

export default function CreateRidePage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const userId = user?.id;
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const route = useRoutePicker();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const selected = vehicles.find((vehicle) => vehicle.id === selectedId) ?? vehicles[0];

  useEffect(() => {
    if (!userId) return;
    let active = true;
    void RideStore.getVehicles(userId).then((items) => { if (active) setVehicles(items); })
      .catch(() => { if (active) toast.error('Kendaraan gagal dimuat.'); });
    return () => { active = false; };
  }, [userId]);

  async function publish(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!userId || !selected) return;
    const form = new FormData(event.currentTarget);
    const from = route.origin.trim();
    const to = route.destination.trim();
    const { pickup, dropoff } = route;
    const schedule = new Date(String(form.get('date')) + 'T' + String(form.get('time')) + ':00+07:00');
    if (!from || !to || !Number.isFinite(schedule.getTime()) || schedule <= new Date()) {
      toast.error('Isi lokasi dan jadwal keberangkatan di masa mendatang.');
      return;
    }
    if (!pickup || !dropoff || mapDistanceMeters(pickup, dropoff) < 1) {
      toast.error('Pilih dua titik yang berbeda dari saran tempat atau peta.');
      return;
    }
    setPending(true);
    try {
      await RideStore.createListing({
        provider_id: userId, vehicle_id: selected.id,
        title: (String(form.get('title')).trim() || from + ' ke ' + to).slice(0, 200),
        description: String(form.get('description')).trim(),
        origin: from, destination: to, origin_lat: pickup.lat, origin_lng: pickup.lng,
        destination_lat: dropoff.lat, destination_lng: dropoff.lng,
        passenger_preference: form.get('passenger-preference') as PassengerPreference, scheduled_at: schedule.toISOString(),
        price: Number(form.get('price')), capacity: Number(form.get('seats')),
      });
      toast.success('Tebengan berhasil dipublikasikan.');
      router.push('/activity?tab=driver');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Tebengan gagal dipublikasikan.');
    } finally { setPending(false); }
  }

  if (isLoading) return <p role="status">Memuat akun…</p>;
  if (!userId) return <div className="surface-panel mx-auto max-w-xl p-6 sm:p-9">
    <h1 className="page-title">Beri tebengan</h1>
    <p className="mt-3 text-sm text-slate-600">Masuk untuk menambahkan kendaraan, mengatur jadwal, dan menerima penumpang.</p>
    <Link href="/login?next=%2Frides%2Fcreate" className={buttonVariants({ className: 'mt-5 gap-1' })}>Masuk <ArrowUpRight className="h-4 w-4" /></Link>
  </div>;
  if (!canDrive(user)) return <section className="surface-panel mx-auto max-w-xl p-6">
    <h1 className="page-title">Beri tebengan</h1>
    <p className="mt-3 text-sm text-slate-600">Penerbitan tebengan tersedia untuk akun pengendara.</p>
    <Link className={buttonVariants({ className: 'mt-4' })} href={user.is_admin ? '/admin' : '/requests/new'}>{user.is_admin ? 'Buka moderasi' : 'Buat rute penumpang'}</Link>
  </section>;

  return (
    <div className="space-y-6">
      <header><h1 className="page-title">Beri tebengan</h1><p className="mt-2 text-sm text-slate-600">Tentukan titik temu, jadwal, dan kursi yang bisa dibagikan.</p></header>
      <form onSubmit={publish} className="grid items-start gap-4 lg:grid-cols-[minmax(20rem,0.9fr)_minmax(0,1.2fr)]">
        <section className="surface-panel grid gap-4 p-4 sm:p-5" aria-labelledby="ride-form-title">
          <h2 id="ride-form-title" className="text-lg font-bold">Detail keberangkatan</h2>
          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <Label htmlFor="ride-vehicle">Kendaraan</Label>
              <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(true)} className="text-rose-700"><Plus className="mr-1 h-4 w-4" />Tambah kendaraan</Button>
            </div>
            {vehicles.length ? <select id="ride-vehicle" className="field-select" value={selected?.id ?? ''} onChange={(event) => setSelectedId(event.target.value)}>
              {vehicles.map((vehicle) => <option key={vehicle.id} value={vehicle.id}>{vehicle.type} · {vehicle.brand} {vehicle.model}</option>)}
            </select> : <p className="rounded-xl border border-dashed border-border p-3 text-sm text-slate-600">Tambahkan kendaraan pertama untuk melanjutkan.</p>}
          </div>
          <RouteFields route={route} />
        </section>
        <section className="surface-panel space-y-3 p-3 lg:col-start-2 lg:row-span-2 lg:row-start-1" aria-labelledby="pick-title">
          <h2 id="pick-title" className="px-1 text-lg font-bold">Titik di peta</h2>
          <RoutePickerMap route={route} />
          <p className="px-1 text-xs text-slate-600">Gunakan titik temu umum. Kalau tempat belum ada di daftar, tulis patokannya lalu pilih pin di peta.</p>
        </section>
        <section className="surface-panel grid gap-4 p-4 sm:p-5 lg:col-start-1" aria-labelledby="ride-schedule-title">
          <h2 id="ride-schedule-title" className="text-lg font-bold">Jadwal dan kursi</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0"><Label htmlFor="date">Tanggal (WIB)</Label><Input id="date" name="date" type="date" min={bandungDate()} className="mt-1 min-w-0 bg-white" required /></div>
            <div className="min-w-0"><Label htmlFor="time">Jam berangkat (WIB)</Label><Input id="time" name="time" type="time" className="mt-1 min-w-0 bg-white" required /></div>
            <div><Label htmlFor="seats">Kursi tersedia</Label><Input id="seats" key={selected?.id} name="seats" type="number" min={1} max={selected?.capacity ?? 1} defaultValue={1} className="mt-1 bg-white" required /></div>
            <div><Label htmlFor="price">Kontribusi per kursi (Rp)</Label><Input id="price" name="price" type="number" min={0} max={1000000} defaultValue={5000} className="mt-1 bg-white" required /></div>
          </div>
          {selected && <p className="flex items-center gap-2 text-xs text-slate-600">{selected.type === 'Mobil' ? <Car className="h-4 w-4" /> : <Bike className="h-4 w-4" />} Kapasitas {selected.capacity} penumpang.</p>}
          <div><Label htmlFor="passenger-preference">Gender penumpang</Label>
            <select id="passenger-preference" name="passenger-preference" className="field-select mt-1" defaultValue="any">
              <option value="any">Semua gender</option>
              {GENDER_OPTIONS.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
            </select>
            <p className="mt-1 text-xs text-slate-600">Jika memilih gender tertentu, pemesan perlu menyatakan pilihan yang sesuai saat mengajukan jemputan.</p>
          </div>
          <div><Label htmlFor="listing-title">Judul (opsional)</Label><Input id="listing-title" name="title" maxLength={200} className="mt-1 bg-white" placeholder="Mis. Tebengan pagi ke kampus" /></div>
          <div><Label htmlFor="description">Catatan (opsional)</Label><Textarea id="description" name="description" maxLength={1000} rows={2} className="mt-1 bg-white" placeholder="Mis. Tunggu di gerbang utama" /></div>
          <Button type="submit" size="lg" disabled={!selected || pending}>{pending ? 'Mempublikasikan…' : 'Publikasikan tebengan'}</Button>
        </section>
      </form>
      <VehicleModal isOpen={open} onClose={() => setOpen(false)} onSuccess={() => {
        void RideStore.getVehicles(userId).then(setVehicles).catch(() => toast.error('Kendaraan gagal dimuat.'));
      }} />
    </div>
  );
}
