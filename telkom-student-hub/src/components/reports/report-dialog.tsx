'use client';

import React, { useState } from 'react';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { RideStore } from '@/lib/services/ride-store';
import { REPORT_REASONS } from '@/lib/report-options';
import { useAuth } from '@/lib/auth-context';
import { toast } from 'sonner';
import { ShieldAlert } from 'lucide-react';

interface ReportDialogProps {
  isOpen: boolean;
  onClose: () => void;
  reportedUserId?: string;
  listingId?: string;
  targetName?: string;
  bookingId?: string;
  onSubmitted?: (id: string) => void;
}

export function ReportDialog({
  isOpen,
  onClose,
  reportedUserId,
  listingId,
  bookingId,
  onSubmitted,
  targetName = 'konten/pengguna ini',
}: ReportDialogProps) {
  const { user } = useAuth();
  const [reason, setReason] = useState(REPORT_REASONS[0]);
  const [description, setDescription] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!user) {
      toast.error('Silakan masuk untuk melaporkan kendala');
      return;
    }

    setIsSubmitting(true);
    try {
      const details = description.trim();
      if (bookingId) {
        const receipt = await RideStore.reportBooking(bookingId, reason, details);
        onSubmitted?.(receipt);
      } else {
        await RideStore.submitReport(user.id, reason, details, reportedUserId, listingId);
      }
      toast.success('Laporan berhasil dikirim ke moderator.');
      onClose();
      setDescription('');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Gagal mengirim laporan');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog
      isOpen={isOpen}
      onClose={() => { if (!isSubmitting) onClose(); }}
      title="Laporkan Masalah"
      description={`Laporkan ${targetName} untuk menjaga keamanan komunitas Telkom Student Hub.`}
    >
      <div className="space-y-4 pt-2">
        <div>
          <Label className="mb-2 block">Pilih Alasan Laporan</Label>
          <div className="space-y-2">
            {REPORT_REASONS.map((r) => (
              <label
                key={r}
                className={`flex items-center p-3 rounded-xl border cursor-pointer text-xs font-medium transition-all ${
                  reason === r
                    ? 'border-rose-500 bg-rose-50/60 dark:bg-rose-950/20 text-rose-900 dark:text-rose-200'
                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <input
                  type="radio"
                  name="report_reason"
                  checked={reason === r}
                  onChange={() => setReason(r)}
                  className="mr-2.5 h-4 w-4 accent-rose-600"
                />
                {r}
              </label>
            ))}
          </div>
        </div>

        <div>
          <Label htmlFor="report-description" className="mb-1 block">Rincian tambahan (opsional)</Label>
          <Textarea
            id="report-description"
            maxLength={1000}
            placeholder="Jelaskan detail kejadian untuk membantu tim verifikasi..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            className="text-xs"
          />
        </div>

        <div className="flex gap-2 pt-2">
          <Button variant="outline" className="flex-1" onClick={onClose} disabled={isSubmitting}>
            Batal
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={isSubmitting}
            className="flex-1 bg-red-600 hover:bg-red-700 text-white font-bold gap-1.5"
          >
            <ShieldAlert className="h-4 w-4" />
            Kirim Laporan
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
