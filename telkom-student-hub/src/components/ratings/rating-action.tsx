'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import type { ServiceOrder } from '@/types/database';
import { RatingDialog } from './rating-dialog';

export function RatingAction({ order, recipientName, onSuccess }: {
  order: ServiceOrder;
  recipientName: string;
  onSuccess: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  if (order.status !== 'completed') return null;
  if (order.has_rated || submitted) return <span className="self-center text-sm text-slate-600">Ulasan sudah dikirim</span>;

  return <>
    <Button size="sm" onClick={() => setOpen(true)}>Beri ulasan</Button>
    {open && <RatingDialog isOpen onClose={() => setOpen(false)} orderId={order.id} toUserName={recipientName}
      onSuccess={() => { setSubmitted(true); onSuccess(); }} />}
  </>;
}
