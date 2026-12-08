'use client';

import { useState } from 'react';
import { Bike, Car } from 'lucide-react';
import { toast } from 'sonner';
import type { VehicleType } from '@/types/database';
import { useAuth } from '@/lib/auth-context';
import { RideStore } from '@/lib/services/ride-store';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export function VehicleModal({ isOpen, onClose, onSuccess }: { isOpen: boolean; onClose: () => void; onSuccess?: () => void }) {
  const { user } = useAuth();
  const [type, setType] = useState<VehicleType>('Motor');
  const [pending, setPending] = useState(false);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) return;
    const form = new FormData(event.currentTarget);
    const value = (field: string) => String(form.get(field) ?? '').trim();
    if (!value('brand') || !value('model')) { toast.error('Lengkapi merek dan model kendaraan.'); return; }
    setPending(true);
    try {
      await RideStore.addVehicle({
        owner_id: user.id, type, brand: value('brand'), model: value('model'), color: value('color'),
        license_plate: '', capacity: type === 'Motor' ? 1 : Number(value('capacity')),
      });
      toast.success('Kendaraan ditambahkan.');
      onClose();
      onSuccess?.();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Kendaraan gagal ditambahkan.');
    } finally { setPending(false); }
  }

  return (
    <Dialog isOpen={isOpen} onClose={onClose} title="Tambah kendaraan">
      <form onSubmit={save} className="grid gap-4">
        <div className="grid grid-cols-2 gap-2">
          {(['Motor', 'Mobil'] as const).map((option) => <Button key={option} type="button" variant={type === option ? 'default' : 'outline'} aria-pressed={type === option}
            onClick={() => setType(option)} className="gap-2">{option === 'Motor' ? <Bike className="h-4 w-4" /> : <Car className="h-4 w-4" />}{option}</Button>)}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div><Label htmlFor="vehicle-brand">Merek</Label><Input id="vehicle-brand" name="brand" maxLength={50} className="mt-1" placeholder="Mis. Honda" required /></div>
          <div><Label htmlFor="vehicle-model">Model</Label><Input id="vehicle-model" name="model" maxLength={50} className="mt-1" placeholder="Mis. Vario" required /></div>
        </div>
        <div><Label htmlFor="vehicle-color">Warna (opsional)</Label><Input id="vehicle-color" name="color" maxLength={50} className="mt-1" /></div>
        {type === 'Mobil' && <div><Label htmlFor="vehicle-capacity">Kapasitas penumpang</Label><Input id="vehicle-capacity" name="capacity" type="number" min={1} max={4} defaultValue={4} required className="mt-1" /></div>}
        <Button type="submit" disabled={pending}>{pending ? 'Menyimpan…' : 'Simpan kendaraan'}</Button>
      </form>
    </Dialog>
  );
}
