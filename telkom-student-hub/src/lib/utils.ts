import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { BANDUNG_TIMEZONE } from './ride-options';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatRupiah(amount: number): string {
  if (amount === 0) return 'Gratis';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDateTime(dateString: string): string {
  try {
    const date = new Date(dateString);
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: BANDUNG_TIMEZONE,
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date);
  } catch {
    return dateString;
  }
}

export function formatTime(dateString: string): string {
  try {
    const date = new Date(dateString);
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: BANDUNG_TIMEZONE,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date);
  } catch {
    return dateString;
  }
}

export function formatDateShort(dateString: string): string {
  try {
    const date = new Date(dateString);
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: BANDUNG_TIMEZONE,
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    }).format(date);
  } catch {
    return dateString;
  }
}

export function getRelativeTime(dateString: string): string {
  try {
    const date = new Date(dateString);
    const now = new Date();
    const diffInMs = date.getTime() - now.getTime();
    const diffInMinutes = Math.round(diffInMs / (1000 * 60));
    const diffInHours = Math.round(diffInMs / (1000 * 60 * 60));
    const diffInDays = Math.round(diffInMs / (1000 * 60 * 60 * 24));

    if (diffInMinutes > 0 && diffInMinutes < 60) {
      return `dalam ${diffInMinutes} menit`;
    }
    if (diffInHours > 0 && diffInHours < 24) {
      return `dalam ${diffInHours} jam`;
    }
    if (diffInDays === 1) {
      return 'Besok';
    }
    if (diffInDays > 1) {
      return `dalam ${diffInDays} hari`;
    }
    if (diffInMinutes < 0 && diffInMinutes > -60) {
      return `${Math.abs(diffInMinutes)} menit lalu`;
    }
    if (diffInHours < 0 && diffInHours > -24) {
      return `${Math.abs(diffInHours)} jam lalu`;
    }
    return formatDateShort(dateString);
  } catch {
    return dateString;
  }
}
