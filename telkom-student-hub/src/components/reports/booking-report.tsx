'use client';

import { useEffect, useState } from 'react';
import { LifeBuoy, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { REPORT_STATUS_LABELS } from '@/lib/report-options';
import { RideStore } from '@/lib/services/ride-store';
import { ReportDialog } from './report-dialog';

export function BookingReport({ bookingId, userId, targetName }: { bookingId: string; userId: string; targetName: string }) {
  const [receipt, setReceipt] = useState<Awaited<ReturnType<typeof RideStore.getBookingReport>>>();
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    void RideStore.getBookingReport(bookingId, userId).then((report) => {
      if (active) { setReceipt(report); setFailed(false); }
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [bookingId, userId, revision]);

  const reportInReview = receipt?.status === 'pending' || receipt?.status === 'reviewed';
  return (
    <section className="grid gap-2 border-t border-border pt-4" aria-label="Bantuan perjalanan">
      <h2 className="flex items-center gap-2 text-sm font-bold"><LifeBuoy className="h-4 w-4 text-rose-700" aria-hidden />Bantuan perjalanan</h2>
      {receipt && <p className="flex flex-wrap items-center gap-2 text-sm" role="status">
        Status laporan <span className="status-chip" data-status={receipt.status}>{REPORT_STATUS_LABELS[receipt.status]}</span>
      </p>}
      {failed && <p className="text-xs text-rose-700" role="alert">Status laporan gagal dimuat.</p>}
      <div className="flex flex-wrap gap-2">
        {!reportInReview && <Button size="sm" variant="outline" onClick={() => setOpen(true)}>Laporkan masalah</Button>}
        {(receipt || failed) && <Button size="sm" variant="ghost" onClick={() => setRevision((value) => value + 1)}>
          <RefreshCw className="mr-1 h-4 w-4" aria-hidden />Perbarui status laporan
        </Button>}
      </div>
      {open && <ReportDialog isOpen bookingId={bookingId} targetName={targetName} onClose={() => setOpen(false)}
        onSubmitted={(id) => { setReceipt({ id, status: 'pending' }); setRevision((value) => value + 1); }} />}
    </section>
  );
}
