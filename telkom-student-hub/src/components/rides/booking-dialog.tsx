'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Crosshair, Minus, Plus } from 'lucide-react';
import { toast } from 'sonner';
import type { Gender, ServiceListing } from '@/types/database';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { RideMap } from '@/components/rides/ride-map';
import { PickupPinEditor } from '@/components/rides/pickup-pin-editor';
import { formatDateTime, formatRupiah } from '@/lib/utils';
import { useAuth } from '@/lib/auth-context';
import { genderLabel, GENDER_OPTIONS } from '@/lib/ride-options';
import { activeRide, RideStore } from '@/lib/services/ride-store';
import { knownPoint, mapPoint, MAX_PICKUP_GPS_ACCURACY_M, type PickupPoint } from '@/lib/map-places';
import { useDeviceLocation } from '@/lib/use-device-location';
import { discardGuestBooking, readGuestBooking, saveGuestBooking } from '@/lib/guest-booking';

interface BookingDialogProps {
  ride: ServiceListing;
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  initialPickup?: PickupPoint | null;
  resumeDraft?: string | null;
}

export function BookingDialog({ ride, isOpen, onClose, onSuccess, initialPickup = null, resumeDraft }: BookingDialogProps) {
  const { user } = useAuth();
  const router = useRouter();
  const [restored] = useState(() => readGuestBooking(ride.id, resumeDraft));
  const firstPickup = restored?.pickup ?? initialPickup;
  const offeredPoint = mapPoint(ride.origin_lat, ride.origin_lng) ?? knownPoint(ride.origin);
  const destinationPoint = mapPoint(ride.destination_lat, ride.destination_lng);
  const gps = useDeviceLocation(isOpen && user && !firstPickup ? 'request' : false);
  const [selectedPickup, setPickup] = useState(firstPickup);
  const pickupChoice = useRef(0);
  const gpsPickup = gps.point ? { lat: gps.point.lat, lng: gps.point.lng, label: 'Lokasi saya' } : null;
  const offeredPickup = offeredPoint ? { ...offeredPoint, label: ride.origin } : null;
  const pickup = selectedPickup ?? (gps.point && gps.point.accuracy <= MAX_PICKUP_GPS_ACCURACY_M ? gpsPickup : offeredPickup);
  const preference = ride.passenger_preference && ride.passenger_preference !== 'any' ? ride.passenger_preference : null;
  const [editing, setEditing] = useState(false);
  const [quantity, setQuantity] = useState(restored?.quantity ?? 1);
  const [note, setNote] = useState(restored?.note ?? '');
  const [gender, setGender] = useState<Gender | ''>(restored?.gender ?? '');
  const [pending, setPending] = useState(false);
  const maxSeats = Math.min(ride.available_capacity, 4);

  useEffect(() => {
    if (isOpen && user) discardGuestBooking(ride.id, resumeDraft);
  }, [isOpen, ride.id, resumeDraft, user]);

  function selectPickup(point: PickupPoint) {
    pickupChoice.current += 1;
    setPickup(point);
  }

  async function selectDeviceLocation() {
    const choice = ++pickupChoice.current;
    const fix = await gps.locate();
    if (fix && choice === pickupChoice.current) setPickup({ lat: fix.lat, lng: fix.lng, label: 'Lokasi saya' });
  }

  async function book(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) {
      const token = saveGuestBooking(ride.id, { pickup: selectedPickup, quantity, gender, note });
      const next = '/rides/' + ride.id + '?book=1' + (token ? '&resume=' + token : '');
      onClose();
      router.push('/login?next=' + encodeURIComponent(next));
      return;
    }
    if (!pickup) { toast.error('Konfirmasi titik jemput terlebih dahulu.'); return; }
    if (preference && gender !== preference) { toast.error('Pilihan gender belum sesuai preferensi pengemudi.'); return; }
    setPending(true);
    try {
      const id = await RideStore.createOrder(ride.id, quantity, note, gender || null, pickup);
      toast.success('Permintaan dan pin jemput dikirim ke pengemudi.');
      onClose();
      onSuccess?.();
      router.push('/bookings/' + id);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Booking gagal dikirim.');
    } finally { setPending(false); }
  }

  return (
    <Dialog isOpen={isOpen} onClose={onClose} title={editing ? 'Tentukan titik jemput' : 'Konfirmasi jemputan'} className="ride-booking-sheet sm:max-w-xl"
      description={editing ? 'Ketuk titik di peta atau gunakan GPS perangkat.' : formatDateTime(ride.scheduled_at) + ' WIB · ' + (ride.provider?.display_name ?? 'Pengemudi')}>
      {editing ? <PickupPinEditor initial={pickup} onCancel={() => setEditing(false)} onConfirm={(point) => {
        selectPickup(point);
        setEditing(false);
      }} /> : <form onSubmit={book} className="grid gap-3">
        {resumeDraft && !restored && <p className="text-sm text-rose-800" role="status">Isi kembali draf dan periksa titik jemput sebelum memesan.</p>}
        <div className="overflow-hidden rounded-2xl border border-border bg-white">
          <RideMap key="preview" origin={pickup?.label} originPoint={pickup} destination={ride.destination}
            destinationPoint={destinationPoint} localRoutingOnly pinLabel="Pratinjau perjalanan" className="h-44 rounded-none border-0 sm:h-52" />
          <div className="trip-stops px-3 py-2">
            <div className="trip-stop"><span className="stop-letter stop-letter-a">A</span><div className="min-w-0 flex-1"><small>Titik jemput</small><strong>{pickup?.label ?? 'Pilih titik di peta'}</strong></div>
              <Button type="button" size="sm" variant="outline" onClick={() => {
                pickupChoice.current += 1;
                setEditing(true);
              }}>{pickup ? 'Ubah pin' : 'Pilih pin'}</Button></div>
            <div className="trip-stop"><span className="stop-letter stop-letter-b">B</span><div><small>Tujuan</small><strong>{ride.destination}</strong></div></div>
          </div>
          {user && <div className="flex flex-wrap items-center gap-1 border-t border-border px-3 py-2">
            <Button type="button" size="sm" variant="ghost" className="text-rose-700" disabled={gps.loading} onClick={() => void selectDeviceLocation()}>
              <Crosshair className="mr-1 h-4 w-4" />{gps.loading ? 'Mencari lokasi…' : 'Pakai lokasi saya'}</Button>
            {offeredPickup && <Button type="button" size="sm" variant="ghost" onClick={() => selectPickup(offeredPickup)}>Titik pengemudi</Button>}
            <p className="basis-full text-xs text-slate-600" role="status">{gps.error || (gps.point
              ? 'Akurasi GPS ±' + Math.round(gps.point.accuracy) + ' m. Periksa pin sebelum dikirim ke pengemudi.'
              : 'Pin dikirim ke pengemudi setelah kamu mengonfirmasi pesanan.')}</p>
          </div>}
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-semibold">Jumlah kursi</span>
          <div className="flex items-center gap-2">
            <Button type="button" size="icon" variant="outline" aria-label="Kurangi kursi" disabled={quantity <= 1} onClick={() => setQuantity(quantity - 1)}><Minus className="h-4 w-4" /></Button>
            <output aria-label="Jumlah kursi" className="w-6 text-center font-bold">{quantity}</output>
            <Button type="button" size="icon" variant="outline" aria-label="Tambah kursi" disabled={quantity >= maxSeats} onClick={() => setQuantity(quantity + 1)}><Plus className="h-4 w-4" /></Button>
          </div>
        </div>
        <div>
          <Label htmlFor="booking-gender">Gender pemesan {preference ? '' : '(opsional)'}</Label>
          <select id="booking-gender" className="field-select mt-1 text-sm" value={gender} required={Boolean(user && preference)} aria-describedby="booking-gender-help" onChange={(event) => setGender(event.target.value as Gender | '')}>
            <option value="">{preference ? 'Pilih gender' : 'Tidak ingin membagikan'}</option>
            {GENDER_OPTIONS.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
          </select>
          <p id="booking-gender-help" className="mt-1 text-xs text-slate-600">{preference && 'Preferensi pengemudi: ' + genderLabel(preference) + '. '}Hanya terlihat olehmu dan pengemudi pada pesanan ini.</p>
        </div>
        <div>
          <Label htmlFor="booking-note">Catatan ke pengemudi (opsional)</Label>
          <Textarea id="booking-note" value={note} onChange={(event) => setNote(event.target.value)} maxLength={500} rows={2} className="mt-1 min-h-14" />
        </div>
        <div className="flex justify-between border-t border-border pt-3 text-sm font-bold"><span>Total kontribusi</span><span className="text-rose-700">{formatRupiah(ride.price * quantity)}</span></div>
        <Button type="submit" disabled={pending || Boolean(user && gps.loading && !selectedPickup) || maxSeats < quantity || !activeRide(ride) || user?.id === ride.provider_id} className="w-full justify-between">
          {pending ? 'Mengirim…' : user ? 'Kirim permintaan' : 'Masuk untuk memesan'} <ArrowRight className="h-4 w-4" />
        </Button>
      </form>}
    </Dialog>
  );
}
