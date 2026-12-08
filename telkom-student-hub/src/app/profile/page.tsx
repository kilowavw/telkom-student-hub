'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Bike, Car, LogOut, Plus, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import type { Gender, Profile, Vehicle } from '@/types/database';
import { useAuth } from '@/lib/auth-context';
import { GENDER_OPTIONS } from '@/lib/ride-options';
import { canDrive } from '@/lib/ride-roles';
import { RideStore } from '@/lib/services/ride-store';
import { VehicleModal } from '@/components/rides/vehicle-modal';
import { Avatar } from '@/components/ui/avatar';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

function ProfileWorkspace({ user }: { user: Profile }) {
  const { logout, updateProfile } = useAuth();
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [vehicleModal, setVehicleModal] = useState(false);
  const [pending, setPending] = useState(false);
  const [revision, setRevision] = useState(0);
  const userId = user.id;
  const isDriver = canDrive(user);

  useEffect(() => {
    if (!isDriver) return;
    let active = true;
    void RideStore.getVehicles(userId).then((items) => { if (active) setVehicles(items); })
      .catch(() => { if (active) toast.error('Kendaraan gagal dimuat.'); });
    return () => { active = false; };
  }, [userId, revision, isDriver]);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get('name')).trim();
    if (!name) { toast.error('Nama perlu diisi.'); return; }
    setPending(true);
    try {
      await updateProfile({
        display_name: name, bio: String(form.get('bio')).trim() || null,
        phone: String(form.get('phone')).trim() || null, gender: (form.get('gender') || null) as Gender | null,
      });
      toast.success('Profil tersimpan.');
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Profil gagal disimpan.'); }
    finally { setPending(false); }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <h1 className="page-title">Profil saya</h1>
      <section className="surface-panel p-5 sm:p-6">
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <Avatar size="lg" fallback={user.display_name} src={user.avatar_url} />
          <div><h2 className="text-lg font-bold">{user.display_name}</h2><p className="text-sm text-slate-600">{user.university} · {user.is_admin ? 'Admin' : user.account_role === 'driver' ? 'Pengendara' : user.account_role === 'passenger' ? 'Penumpang' : 'Anggota'}</p></div>
          {user.student_verified && <span className="status-chip ml-auto inline-flex items-center gap-1"><ShieldCheck className="h-4 w-4" /> Email kampus terverifikasi</span>}
        </div>
        {user.rating_count > 0 && <p className="mb-4 text-sm text-slate-700">Rating pengemudi {Number(user.rating_average).toFixed(1)} / 5 dari {user.rating_count} ulasan.</p>}
        {Boolean(user.passenger_rating_count) && <p className="mb-4 text-sm text-slate-700">Rating sebagai penumpang {Number(user.passenger_rating_average).toFixed(1)} / 5 dari {user.passenger_rating_count} ulasan.</p>}
        <form onSubmit={save} className="grid gap-4 border-t border-border pt-4 sm:grid-cols-2">
          <div><Label htmlFor="profile-name">Nama tampilan</Label><Input id="profile-name" name="name" defaultValue={user.display_name} maxLength={80} className="mt-1 bg-white" required /></div>
          <div><Label htmlFor="profile-phone">Nomor HP pribadi (opsional)</Label><Input id="profile-phone" name="phone" defaultValue={user.phone ?? ''} maxLength={30} type="tel" className="mt-1 bg-white" /></div>
          <div><Label htmlFor="profile-bio">Bio (opsional)</Label><Input id="profile-bio" name="bio" defaultValue={user.bio ?? ''} maxLength={250} className="mt-1 bg-white" /></div>
          <div><Label htmlFor="profile-gender">Gender pengemudi (opsional)</Label>
            <select id="profile-gender" name="gender" defaultValue={user.gender ?? ''} aria-describedby="profile-gender-note" className="field-select mt-1 text-sm">
              <option value="">Tidak ingin membagikan</option>
              {GENDER_OPTIONS.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
            </select>
            <p id="profile-gender-note" className="mt-1 text-xs text-slate-600">Jika diisi, gender tampil di tebenganmu dan dapat digunakan sebagai filter.</p>
          </div>
          <div><Button type="submit" disabled={pending}>{pending ? 'Menyimpan…' : 'Simpan profil'}</Button></div>
        </form>
      </section>
      {isDriver && <section className="surface-panel p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">Kendaraan saya</h2>
          <Button variant="outline" onClick={() => setVehicleModal(true)}><Plus className="mr-1 h-4 w-4" />Tambah kendaraan</Button></div>
        {!vehicles.length && <p className="text-sm text-slate-600">Tambahkan kendaraan untuk mempublikasikan tebengan.</p>}
        <ul className="grid gap-2 sm:grid-cols-2">{vehicles.map((vehicle) => <li key={vehicle.id} className="flex items-center gap-2 rounded-xl border border-border bg-white p-3">
          {vehicle.type === 'Motor' ? <Bike className="h-5 w-5 text-rose-700" /> : <Car className="h-5 w-5 text-rose-700" />}
          <span><strong className="block text-sm">{[vehicle.brand, vehicle.model].join(' ').trim() || vehicle.type}</strong><small className="text-slate-600">{vehicle.capacity} kursi {vehicle.color && '· ' + vehicle.color}</small></span>
        </li>)}</ul>
      </section>}
      <div className="flex flex-wrap gap-2">
        {user.is_admin && <Link href="/admin" className={buttonVariants()}>Buka moderasi</Link>}
        <Button variant="outline" onClick={logout}><LogOut className="mr-1 h-4 w-4" />Keluar</Button>
      </div>
      <VehicleModal isOpen={vehicleModal} onClose={() => setVehicleModal(false)} onSuccess={() => setRevision((current) => current + 1)} />
    </div>
  );
}

export default function ProfilePage() {
  const { user, isLoading } = useAuth();
  if (isLoading) return <p role="status">Memuat profil…</p>;
  if (user) return <ProfileWorkspace key={user.id} user={user} />;
  return <div className="surface-panel mx-auto max-w-xl p-8">
    <h1 className="page-title">Profil saya</h1><p className="mt-2 text-sm text-slate-600">Masuk untuk melihat akun dan mengelola kendaraanmu.</p>
    <Link href="/login" className={buttonVariants({ className: 'mt-5' })}>Masuk</Link>
  </div>;
}
