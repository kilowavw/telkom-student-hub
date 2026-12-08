'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/lib/auth-context';
import { mapDistanceMeters } from '@/lib/map-places';
import { bandungDate, GENDER_OPTIONS } from '@/lib/ride-options';
import { canRequest } from '@/lib/ride-roles';
import { RideStore } from '@/lib/services/ride-store';
import { RouteFields, RoutePickerMap, useRoutePicker } from '@/components/rides/route-picker';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { Gender } from '@/types/database';

export function RequestForm({ initialOrigin, initialDestination }: { initialOrigin?: string; initialDestination?: string }) {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const route = useRoutePicker(initialOrigin, initialDestination);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function publish(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !canRequest(user)) return;
    setError('');
    const fields = new FormData(event.currentTarget);
    const { pickup, dropoff } = route;
    if (!pickup || !dropoff || mapDistanceMeters(pickup, dropoff) < 1) {
      setError('Pilih dua titik yang berbeda dari saran tempat atau peta.');
      return;
    }
    const schedule = new Date(fields.get('date') + 'T' + fields.get('time') + ':00+07:00');
    if (!Number.isFinite(schedule.getTime()) || schedule <= new Date()) {
      setError('Pilih jadwal keberangkatan di masa mendatang.');
      return;
    }
    setSaving(true);
    try {
      await RideStore.postRideRequest({
        origin: pickup, destination: dropoff, departure: schedule.toISOString(),
        seats: Number(fields.get('seats')), budget: Number(fields.get('budget')),
        note: String(fields.get('note')).trim(), gender: (fields.get('gender') || null) as Gender | null,
      });
      toast.success('Rute dipublikasikan. Pengendara bisa mengirim tawaran.');
      router.push('/requests');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Permintaan gagal dikirim.');
    } finally { setSaving(false); }
  }

  if (isLoading) return <p role="status">Memuat akun…</p>;
  if (!user || !canRequest(user)) {
    const draft = new URLSearchParams();
    if (initialOrigin) draft.set('origin', initialOrigin);
    if (initialDestination) draft.set('destination', initialDestination);
    const next = '/requests/new' + (draft.size ? '?' + draft : '');
    return <section className="surface-panel mx-auto max-w-xl p-6">
      <h1 className="page-title">Buat rute</h1>
      <p className="mt-3 text-sm text-slate-600">{user ? 'Pembuatan permintaan tersedia untuk akun penumpang.' : 'Masuk untuk membuat rute dan menerima tawaran pengendara.'}</p>
      <Link href={user ? (user.is_admin ? '/admin' : '/requests') : '/login?next=' + encodeURIComponent(next)}
        className={buttonVariants({ className: 'mt-5' })}>{user ? (user.is_admin ? 'Buka moderasi' : 'Lihat permintaan') : 'Masuk'}</Link>
    </section>;
  }

  return <div className="space-y-5">
    <Link href="/requests" className="inline-flex items-center gap-2 text-sm font-bold text-rose-800"><ArrowLeft size={16} aria-hidden /> Permintaan perjalanan</Link>
    <header>
      <h1 className="page-title">Buat rute</h1>
      <p className="mt-2 text-sm text-slate-600">Tentukan titik temu dan ajukan anggaran. Kamu bisa memilih dari tawaran pengendara.</p>
    </header>
    <form className="grid items-start gap-4 lg:grid-cols-[minmax(20rem,0.9fr)_minmax(0,1.2fr)]" onSubmit={publish}>
      <section className="surface-panel space-y-3 p-4 sm:p-5">
        <h2 className="text-lg font-bold">Titik perjalanan</h2>
        <RouteFields route={route} />
      </section>
      <section className="surface-panel space-y-3 p-3 lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <h2 className="px-1 text-lg font-bold">Peta rute</h2>
        <RoutePickerMap route={route} />
        <p className="px-1 text-xs text-slate-600">Gunakan titik temu umum. Titik dan catatan akan terlihat oleh pengendara yang masuk.</p>
      </section>
      <section className="surface-panel grid gap-3 p-4 sm:p-5 lg:col-start-1">
        <h2 className="text-lg font-bold">Jadwal dan anggaran</h2>
        <div className="grid grid-cols-2 gap-3">
          <div className="min-w-0"><Label htmlFor="request-date">Tanggal (WIB)</Label><Input id="request-date" name="date" type="date" min={bandungDate()} defaultValue={bandungDate()} className="mt-1" required /></div>
          <div className="min-w-0"><Label htmlFor="request-time">Jam berangkat (WIB)</Label><Input id="request-time" name="time" type="time" className="mt-1" required /></div>
          <div><Label htmlFor="request-seats">Jumlah kursi</Label><Input id="request-seats" name="seats" type="number" min={1} max={4} defaultValue={1} className="mt-1" required /></div>
          <div><Label htmlFor="request-budget">Anggaran per kursi (Rp)</Label><Input id="request-budget" name="budget" type="number" min={0} max={1000000} defaultValue={5000} className="mt-1" required /></div>
        </div>
        <div><Label htmlFor="request-gender">Gender penumpang</Label>
          <select id="request-gender" name="gender" className="field-select mt-1">
            <option value="">Tidak dibagikan</option>
            {GENDER_OPTIONS.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
        <div><Label htmlFor="request-note">Catatan titik temu (opsional)</Label><Textarea id="request-note" name="note" className="mt-1" rows={2} maxLength={280} placeholder="Mis. tunggu di pos keamanan" /></div>
        {error && <p role="alert" className="text-sm font-semibold text-rose-800">{error}</p>}
        <Button type="submit" size="lg" disabled={saving} className="justify-between">{saving ? 'Mengirim…' : 'Kirim permintaan'}<ArrowRight size={19} aria-hidden /></Button>
      </section>
    </form>
  </div>;
}
