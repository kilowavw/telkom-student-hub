'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ArrowRight, CarFront, Clock, Plus, RefreshCw, Users } from 'lucide-react';
import { toast } from 'sonner';
import { RideMap } from '@/components/rides/ride-map';
import { RideRoutePreview } from '@/components/rides/ride-route-preview';
import { Button, buttonVariants } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/lib/auth-context';
import { canDrive, canRequest } from '@/lib/ride-roles';
import { RideStore } from '@/lib/services/ride-store';
import { formatDateTime, formatRupiah } from '@/lib/utils';
import type { Profile, RideRequest, RideRequestOffer, Vehicle } from '@/types/database';

type Mode = 'mine' | 'board';
type Selection =
  | { kind: 'map' | 'offer' | 'cancel'; request: RideRequest }
  | { kind: 'accept'; request: RideRequest; offer: RideRequestOffer };

export default function RequestsPage() {
  const { user, isLoading } = useAuth();
  if (isLoading) return <p role="status">Memuat akun…</p>;
  if (!user || (!canDrive(user) && !canRequest(user))) return <section className="surface-panel mx-auto max-w-xl p-6">
    <h1 className="page-title">Permintaan perjalanan</h1>
    <p className="mt-3 text-sm text-slate-600">{user ? 'Fitur ini tersedia untuk penumpang dan pengendara.' : 'Masuk untuk mengirim permintaan atau menawarkan jemputan.'}</p>
    <Link href={user ? '/admin' : '/login?next=%2Frequests'} className={buttonVariants({ className: 'mt-5' })}>{user ? 'Buka moderasi' : 'Masuk'}</Link>
  </section>;
  return <RequestBoard key={user.id} user={user} />;
}

function RequestBoard({ user }: { user: Profile }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(canRequest(user) ? 'mine' : 'board');
  const [snapshot, setSnapshot] = useState<{ mode: Mode; items: RideRequest[]; checkedAt: number }>();
  const [vehicles, setVehicles] = useState<Vehicle[]>();
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [pending, setPending] = useState(false);
  const [actionError, setActionError] = useState('');
  const requests = snapshot?.mode === mode ? snapshot.items : undefined;
  const canOffer = canDrive(user);

  useEffect(() => {
    let active = true;
    let inProgress = false;
    async function load() {
      if (inProgress || document.hidden) return;
      inProgress = true;
      try {
        const items = await RideStore.getRideRequests(user.id, mode);
        if (active) { setSnapshot({ mode, items, checkedAt: Date.now() }); setError(''); }
      } catch (failure) {
        if (active) setError(failure instanceof Error ? failure.message : 'Permintaan gagal dimuat.');
      } finally { inProgress = false; }
    }
    void load();
    const timer = window.setInterval(() => void load(), 10000);
    document.addEventListener('visibilitychange', load);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', load);
    };
  }, [user.id, mode, revision]);

  useEffect(() => {
    if (!canOffer) return;
    let active = true;
    void RideStore.getVehicles(user.id).then((items) => { if (active) setVehicles(items); })
      .catch(() => { if (active) toast.error('Kendaraan gagal dimuat. Muat ulang untuk mencoba lagi.'); });
    return () => { active = false; };
  }, [user.id, canOffer, revision]);

  function open(next: Selection) {
    setActionError('');
    setSelection(next);
  }

  function refresh() { setRevision((value) => value + 1); }

  async function perform(action: () => Promise<void>, success: string) {
    if (pending) return;
    setPending(true);
    setActionError('');
    try {
      await action();
      toast.success(success);
      setSelection(null);
      refresh();
    } catch (failure) {
      setActionError(failure instanceof Error ? failure.message : 'Tindakan gagal. Coba lagi.');
    } finally { setPending(false); }
  }

  const target = selection?.request;
  const previousOffer = target?.offers.find((offer) => offer.driver_id === user.id);
  const candidates = vehicles?.filter((vehicle) => vehicle.capacity >= (target?.seats ?? 0));

  return <div className="mx-auto max-w-5xl space-y-5">
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="page-title">{mode === 'mine' ? 'Permintaan saya' : 'Cari penumpang'}</h1>
        <p className="mt-2 text-sm text-slate-600">{mode === 'mine' ? 'Bandingkan tawaran sebelum memilih pengendara.' : 'Lihat titik jemput dan tujuan sebelum mengajukan tarif.'}</p></div>
      {canRequest(user) && <Link href="/requests/new" className={buttonVariants({ className: 'gap-2' })}><Plus size={18} aria-hidden /> Buat rute</Link>}
    </header>
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
      {canRequest(user) && canOffer ? <div className="flex gap-2">
        <Button type="button" size="sm" variant={mode === 'mine' ? 'default' : 'outline'} aria-pressed={mode === 'mine'} onClick={() => setMode('mine')}>Rute saya</Button>
        <Button type="button" size="sm" variant={mode === 'board' ? 'default' : 'outline'} aria-pressed={mode === 'board'} onClick={() => setMode('board')}>Cari penumpang</Button>
      </div> : <span className="text-sm font-semibold text-slate-600">{mode === 'mine' ? 'Rute yang kamu buat' : 'Permintaan dan tawaranmu'}</span>}
      <Button size="sm" variant="outline" className="gap-2" onClick={refresh}><RefreshCw size={15} aria-hidden /> Muat ulang</Button>
    </div>
    {error && <p role="alert" className="text-sm text-rose-800">{error}</p>}
    {!requests && !error && <p role="status" className="text-sm text-slate-600">Memuat permintaan…</p>}
    {requests?.length === 0 && <p className="surface-panel p-5 text-sm text-slate-600">{mode === 'mine' ? 'Belum ada rute yang kamu kirim.' : 'Belum ada permintaan yang bisa kamu tawar.'}</p>}
    {requests?.map((request) => {
      const openNow = request.status === 'open' && Date.parse(request.scheduled_at) > (snapshot?.checkedAt ?? 0);
      const ownOffer = request.offers.find((offer) => offer.driver_id === user.id);
      const booking = request.booking_id && (mode === 'mine' || ownOffer?.id === request.selected_offer_id) ? request.booking_id : null;
      const status = request.status === 'matched' ? 'Pengendara dipilih' : request.status === 'cancelled' ? 'Dibatalkan' : !openNow ? 'Jadwal lewat'
        : mode === 'mine' ? request.offers.length + ' tawaran' : ownOffer ? 'Tawaran terkirim' : 'Terbuka';
      return <article key={request.id} className="surface-panel space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs font-semibold text-slate-600">
            <span className="inline-flex items-center gap-1"><Clock size={15} aria-hidden />{formatDateTime(request.scheduled_at)} WIB</span>
            <span className="inline-flex items-center gap-1"><Users size={15} aria-hidden />{request.seats} kursi</span>
          </div>
          <span className="status-chip">{status}</span>
        </div>
        <RideRoutePreview from={{ lat: request.origin_lat, lng: request.origin_lng }} to={{ lat: request.destination_lat, lng: request.destination_lng }}
          origin={request.origin} destination={request.destination} localOnly onExpand={() => open({ kind: 'map', request })} />
        {request.note && <p className="break-words text-sm text-slate-700">{request.note}</p>}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm"><span className="text-slate-600">Anggaran per kursi</span> <strong>{formatRupiah(request.budget)}</strong></p>
          {booking ? <Link href={'/bookings/' + booking} className={buttonVariants({ size: 'sm', className: 'gap-2' })}>Detail jemputan <ArrowRight size={16} aria-hidden /></Link>
            : openNow && (mode === 'board' ? <Button size="sm" onClick={() => open({ kind: 'offer', request })}>{ownOffer ? 'Ubah tawaran' : 'Tawarkan jemputan'}</Button>
              : <Button size="sm" variant="outline" onClick={() => open({ kind: 'cancel', request })}>Batalkan rute</Button>)}
        </div>
        {mode === 'mine' && openNow && request.offers.length > 0 && <section className="space-y-2 border-t border-border pt-3" aria-label="Tawaran pengendara">
          {[...request.offers].sort((a, b) => a.price - b.price).map((offer) => <div key={offer.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-white p-3">
            <div className="min-w-0">
              <strong>{offer.driver?.display_name ?? 'Pengendara'}</strong>
              <p className="text-xs text-slate-600">{offer.vehicle?.type} {offer.vehicle?.brand} {offer.vehicle?.model}{offer.driver?.rating_count ? ' · ★ ' + offer.driver.rating_average.toLocaleString('id-ID') : ''}</p>
              <p className="text-sm">{formatRupiah(offer.price * request.seats)} total <span className="text-xs text-slate-600">({formatRupiah(offer.price)} per kursi)</span></p>
              {offer.note && <p className="break-words text-xs text-slate-600">{offer.note}</p>}
            </div>
            <Button size="sm" onClick={() => open({ kind: 'accept', request, offer })}>Pilih pengendara</Button>
          </div>)}
        </section>}
        {mode === 'board' && ownOffer && <p className="text-xs text-slate-600">Tawaranmu {formatRupiah(ownOffer.price)} per kursi.</p>}
      </article>;
    })}

    {selection && target && <Dialog isOpen onClose={() => { if (!pending) setSelection(null); }}
      title={selection.kind === 'map' ? 'Rute perjalanan' : selection.kind === 'offer' ? 'Tawaran jemputan' : selection.kind === 'accept' ? 'Pilih pengendara ini?' : 'Batalkan rute?'}
      description={target.origin + ' → ' + target.destination} className={selection.kind === 'map' ? 'sm:max-w-2xl' : undefined}>
      {selection.kind === 'map' && <RideMap origin={target.origin} destination={target.destination}
        originPoint={{ lat: target.origin_lat, lng: target.origin_lng }} destinationPoint={{ lat: target.destination_lat, lng: target.destination_lng }}
        localRoutingOnly className="h-72 sm:h-96" />}
      {selection.kind === 'offer' && (candidates?.length ? <form className="space-y-3" onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        void perform(async () => { await RideStore.submitRideOffer(target.id, String(form.get('vehicle')), Number(form.get('price')), String(form.get('note'))); }, 'Tawaranmu dikirim.');
      }}>
        <div><Label htmlFor="offer-vehicle">Kendaraan</Label><select id="offer-vehicle" name="vehicle" required className="field-select mt-1" defaultValue={previousOffer?.vehicle_id}>
          {candidates.map((vehicle) => <option key={vehicle.id} value={vehicle.id}>{vehicle.type} · {vehicle.brand} {vehicle.model} ({vehicle.capacity} kursi)</option>)}
        </select></div>
        <div><Label htmlFor="offer-price">Tarif per kursi (Rp)</Label><Input id="offer-price" name="price" type="number" min={0} max={1000000} required className="mt-1" defaultValue={previousOffer?.price ?? target.budget} /></div>
        <div><Label htmlFor="offer-note">Pesan untuk penumpang (opsional)</Label><Textarea id="offer-note" name="note" className="mt-1" rows={2} maxLength={280} defaultValue={previousOffer?.note} /></div>
        <Button type="submit" disabled={pending} className="w-full">{pending ? 'Mengirim…' : 'Kirim tawaran'}</Button>
      </form> : vehicles ? <div className="space-y-3">
        <p className="text-sm text-slate-600">Tambahkan kendaraan yang memiliki minimal {target.seats} kursi penumpang.</p>
        <Link href="/profile" className={buttonVariants({ className: 'gap-2' })}><CarFront size={17} aria-hidden /> Kelola kendaraan</Link>
      </div> : <p className="text-sm text-slate-600">Daftar kendaraan belum tersedia.</p>)}
      {selection.kind === 'accept' && <div className="space-y-3">
        <p className="text-sm"><strong>{selection.offer.driver?.display_name ?? 'Pengendara'}</strong> akan menerima konfirmasi jemputan. Total untuk {target.seats} kursi <strong>{formatRupiah(selection.offer.price * target.seats)}</strong>.</p>
        <Button disabled={pending} className="w-full" onClick={() => void perform(async () => {
          const id = await RideStore.acceptRideOffer(target.id, selection.offer.id, selection.offer.price);
          router.push('/bookings/' + id);
        }, 'Jemputan dikonfirmasi.')}>{pending ? 'Mengonfirmasi…' : 'Konfirmasi jemputan'}</Button>
      </div>}
      {selection.kind === 'cancel' && <div className="space-y-3">
        <p className="text-sm">Pengendara tidak bisa lagi mengirim tawaran untuk rute ini.</p>
        <Button disabled={pending} className="w-full" onClick={() => void perform(() => RideStore.cancelRideRequest(target.id), 'Rute dibatalkan.')}>Batalkan permintaan</Button>
      </div>}
      {actionError && <p role="alert" className="mt-3 text-sm font-semibold text-rose-800">{actionError}</p>}
    </Dialog>}
  </div>;
}
