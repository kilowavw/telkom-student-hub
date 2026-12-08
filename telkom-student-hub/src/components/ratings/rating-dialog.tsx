'use client';

import React, { useState } from 'react';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Star } from 'lucide-react';
import { RideStore } from '@/lib/services/ride-store';
import { toast } from 'sonner';

interface RatingDialogProps {
  isOpen: boolean;
  onClose: () => void;
  orderId: string;
  toUserName: string;
  onSuccess?: () => void;
}

export function RatingDialog({
  isOpen,
  onClose,
  orderId,
  toUserName,
  onSuccess,
}: RatingDialogProps) {
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [review, setReview] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    setIsSubmitting(true);
    try {
      await RideStore.submitRating(orderId, rating, review);
      toast.success('Ulasan berhasil dikirim! Terima kasih atas masukanmu.');
      onClose();
      if (onSuccess) onSuccess();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Gagal mengirim ulasan');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog
      isOpen={isOpen}
      onClose={() => { if (!isSubmitting) onClose(); }}
      title="Bagaimana Pengalamanmu?"
      description={`Berikan ulasan jujur untuk ${toUserName} setelah perjalanan bersama.`}
    >
      <div className="space-y-5 pt-2 text-center">
        {/* Star Selection */}
        <div className="flex justify-center space-x-2 py-2">
          {[1, 2, 3, 4, 5].map((star) => {
            const isFilled = star <= (hoverRating || rating);
            return (
              <button
                key={star}
                type="button"
                aria-label={star + ' bintang'}
                aria-pressed={star === rating}
                onMouseEnter={() => setHoverRating(star)}
                onMouseLeave={() => setHoverRating(0)}
                onClick={() => setRating(star)}
                className="rounded-md p-1 transition-transform hover:scale-110"
              >
                <Star
                  className={`h-9 w-9 ${
                    isFilled
                      ? 'fill-rose-700 text-rose-700'
                      : 'text-slate-300 dark:text-slate-700'
                  }`}
                />
              </button>
            );
          })}
        </div>

        <div>
          <Label htmlFor="review-text" className="text-left mb-1.5 block">Ulasan (opsional)</Label>
          <Textarea
            id="review-text"
            maxLength={500}
            placeholder="Ceritakan pengalaman perjalananmu..."
            value={review}
            onChange={(e) => setReview(e.target.value)}
            rows={3}
            className="text-xs text-left"
          />
        </div>

        <div className="flex gap-2 pt-2">
          <Button variant="outline" className="flex-1" onClick={onClose} disabled={isSubmitting}>
            Nanti Saja
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={isSubmitting}
            className="flex-1 bg-rose-600 hover:bg-rose-700 text-white font-bold"
          >
            Kirim Ulasan
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
