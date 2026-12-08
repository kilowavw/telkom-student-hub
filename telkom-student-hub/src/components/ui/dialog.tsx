'use client';

import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface DialogProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
}

export function Dialog({ isOpen, onClose, title, description, children, className }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || !isOpen) return;
    dialog.showModal();
    return () => dialog.close();
  }, [isOpen]);
  return (
    <dialog ref={ref} aria-labelledby={title ? titleId : undefined} aria-describedby={description ? descriptionId : undefined}
      className={cn('hub-dialog fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl border border-border bg-white p-5 text-foreground shadow-xl sm:p-6', className)}
      onCancel={(event) => { event.preventDefault(); onClose(); }}>
      <button type="button" className="absolute top-3 right-3 grid h-10 w-10 place-items-center rounded-lg text-slate-600 hover:bg-slate-100" aria-label="Tutup dialog" onClick={onClose}>
        <X className="h-5 w-5" aria-hidden />
      </button>
      {(title || description) && <header className="mb-4 pr-9">
        {title && <h2 id={titleId} className="text-xl font-bold tracking-tight">{title}</h2>}
        {description && <p id={descriptionId} className="mt-1 text-sm text-slate-600">{description}</p>}
      </header>}
      {isOpen && children}
    </dialog>
  );
}
