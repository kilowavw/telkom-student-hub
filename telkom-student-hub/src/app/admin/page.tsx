'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/lib/auth-context';
import { RideStore, activeRide } from '@/lib/services/ride-store';
import { REPORT_STATUS_LABELS } from '@/lib/report-options';
import { formatDateTime } from '@/lib/utils';
import type { Report, ServiceListing } from '@/types/database';
import { Button, buttonVariants } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';

export default function AdminPage() {
  const { user, isLoading } = useAuth();
  const adminId = user?.is_admin ? user.id : null;
  const [panel, setPanel] = useState('reports');
  const [reports, setReports] = useState<Report[]>([]);
  const [rides, setRides] = useState<ServiceListing[]>([]);
  const [status, setStatus] = useState('loading');
  const [filter, setFilter] = useState('open');
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [targetRide, setTargetRide] = useState<ServiceListing | null>(null);
  const queue = reports.filter((report) => report.status === 'pending' || report.status === 'reviewed');

  useEffect(() => {
    if (!adminId) return;
    let active = true;
    void Promise.all([RideStore.getReports(), RideStore.getListings(true)]).then(([incidents, listings]) => {
      if (active) { setReports(incidents); setRides(listings); setStatus('ready'); }
    }).catch(() => { if (active) setStatus('error'); });
    return () => { active = false; };
  }, [adminId, revision]);

  async function act(action: () => Promise<void>) {
    setBusy(true);
    try {
      await action();
      setRevision((current) => current + 1);
      toast.success('Perubahan moderasi tersimpan.');
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Perubahan gagal disimpan.');
      return false;
    } finally { setBusy(false); }
  }

  if (isLoading) return <p role="status">Memuat akun…</p>;
  if (!adminId) return <div className="surface-panel mx-auto max-w-xl p-8">
    <ShieldCheck className="mb-4 h-7 w-7 text-rose-700" /><h1 className="page-title">Akses moderasi</h1>
    <p className="mt-2 text-sm text-slate-600">Halaman ini memerlukan akun admin.</p>
    <Link href={!user ? '/login' : '/'} className={buttonVariants({ className: 'mt-5' })}>{user ? 'Kembali ke beranda' : 'Masuk'}</Link>
  </div>;

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <header><h1 className="page-title">Moderasi layanan</h1><p className="mt-2 text-sm text-slate-600">Tinjau laporan komunitas dan kelola tebengan yang perlu diturunkan.</p></header>
      {status === 'loading' && <p role="status">Memuat data moderasi…</p>}
      {status === 'error' && <p role="alert">Data gagal dimuat. <button onClick={() => setRevision(revision + 1)} className="font-bold text-rose-700 underline">Coba lagi</button></p>}
      {status === 'ready' && <>
        <dl className="surface-panel grid grid-cols-3 gap-2 p-3 sm:p-5" aria-label="Ringkasan data terbaru">
          <div><dt className="text-xs text-slate-600">Laporan baru</dt><dd className="text-2xl font-bold text-rose-700">{reports.filter((report) => report.status === 'pending').length}</dd></div>
          <div><dt className="text-xs text-slate-600">Menunggu tindakan</dt><dd className="text-2xl font-bold">{queue.length}</dd></div>
          <div><dt className="text-xs text-slate-600">Tebengan aktif</dt><dd className="text-2xl font-bold">{rides.filter(activeRide).length}</dd></div>
        </dl>
        <div className="flex gap-2 border-b border-border pb-3">
          <Button variant={panel === 'reports' ? 'default' : 'outline'} aria-pressed={panel === 'reports'} onClick={() => setPanel('reports')}>Laporan</Button>
          <Button variant={panel === 'rides' ? 'default' : 'outline'} aria-pressed={panel === 'rides'} onClick={() => setPanel('rides')}>Tebengan</Button>
        </div>
        {panel === 'reports' ? <section className="grid gap-3" aria-label="Antrean laporan">
          <label className="text-sm font-semibold">Filter laporan <select className="field-select ml-2 max-w-48" value={filter} onChange={(event) => setFilter(event.target.value)}>
            <option value="open">Menunggu tindakan</option><option value="all">Semua laporan terbaru</option>
          </select></label>
          {!(filter === 'open' ? queue : reports).length && <p className="surface-panel p-5 text-sm text-slate-600">Belum ada laporan pada tampilan ini.</p>}
          {(filter === 'open' ? queue : reports).map((report) => <article className="surface-panel grid gap-3 p-4" key={report.id}>
            <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="font-bold">{report.reason}</h2><span className="status-chip" data-status={report.status}>{REPORT_STATUS_LABELS[report.status]}</span></div>
            <p className="text-xs text-slate-600">Masuk {formatDateTime(report.created_at)} WIB {report.status !== 'pending' && ' · Diperbarui ' + formatDateTime(report.updated_at) + ' WIB'}</p>
            {report.description && <p className="break-words text-sm">{report.description}</p>}
            {report.listing_id && <Link href={'/rides/' + report.listing_id} className="text-sm font-semibold text-rose-700 underline">Lihat perjalanan yang dilaporkan</Link>}
            {report.order_id && <p className="break-words text-xs text-slate-600">ID pesanan <code>{report.order_id}</code></p>}
            {(report.status === 'pending' || report.status === 'reviewed') && <div className="flex flex-wrap gap-2">
              {report.status === 'pending' && <Button size="sm" variant="outline" disabled={busy} onClick={() => void act(() => RideStore.updateReport(report.id, 'reviewed'))}>Tandai ditinjau</Button>}
              <Button size="sm" disabled={busy} onClick={() => void act(() => RideStore.updateReport(report.id, 'resolved'))}>Selesaikan laporan</Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => void act(() => RideStore.updateReport(report.id, 'dismissed'))}>Tutup tanpa tindakan</Button>
            </div>}
          </article>)}
        </section> : <section className="grid gap-3" aria-label="Moderasi tebengan">
          {!rides.length && <p className="surface-panel p-5 text-sm text-slate-600">Belum ada tebengan.</p>}
          {rides.map((ride) => <article key={ride.id} className="surface-panel flex flex-wrap items-center justify-between gap-2 p-4">
            <div><Link href={'/rides/' + ride.id} className="font-bold hover:underline">{ride.origin} → {ride.destination}</Link>
              <p className="mt-1 text-xs text-slate-600">{formatDateTime(ride.scheduled_at)} WIB · {activeRide(ride) ? 'Aktif' : ride.status === 'active' ? 'Jadwal lewat' : ride.status === 'cancelled' ? 'Dibatalkan' : 'Selesai'}</p></div>
            {ride.status === 'active' && <Button variant="outline" size="sm" disabled={busy} onClick={() => setTargetRide(ride)}>Turunkan tebengan</Button>}
          </article>)}
        </section>}
      </>}
      {targetRide && <Dialog isOpen title="Turunkan tebengan?" description="Tebengan akan dibatalkan bersama pesanan aktif terkait."
        onClose={() => { if (!busy) setTargetRide(null); }}>
        <div className="flex justify-end gap-2"><Button variant="outline" disabled={busy} onClick={() => setTargetRide(null)}>Kembali</Button>
          <Button disabled={busy} onClick={async () => {
            if (await act(() => RideStore.closeRide(targetRide.id, 'cancelled'))) setTargetRide(null);
          }}>Turunkan tebengan</Button></div>
      </Dialog>}
    </div>
  );
}
