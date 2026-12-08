import { mapPoint, type PickupPoint } from '@/lib/map-places';
import { GENDER_OPTIONS } from '@/lib/ride-options';
import type { Gender } from '@/types/database';

const storageKey = 'telkom-hub.booking-draft';
const draftLifetimeMs = 15 * 60 * 1000;

interface BookingDraft {
  pickup: PickupPoint | null;
  quantity: number;
  gender: Gender | '';
  note: string;
}

function storedDraft() {
  try {
    const raw = sessionStorage.getItem(storageKey);
    return raw ? JSON.parse(raw) as { token?: string; rideId?: string; savedAt?: number; draft?: Partial<BookingDraft> } | null : null;
  } catch { return null; }
}

export function saveGuestBooking(rideId: string, draft: BookingDraft) {
  try {
    const token = crypto.randomUUID().replaceAll('-', '');
    sessionStorage.setItem(storageKey, JSON.stringify({ token, rideId, savedAt: Date.now(), draft }));
    return token;
  } catch { return null; }
}

export function readGuestBooking(rideId: string, token?: string | null): BookingDraft | null {
  if (!token || !/^[a-f0-9]{32}$/i.test(token)) return null;
  const item = storedDraft();
  if (!item || item.token !== token || item.rideId !== rideId || !item.draft || typeof item.savedAt !== 'number' ||
    item.savedAt > Date.now() || Date.now() - item.savedAt > draftLifetimeMs) return null;

  const { pickup, quantity, gender, note } = item.draft;
  const point = mapPoint(pickup?.lat, pickup?.lng);
  const label = typeof pickup?.label === 'string' ? pickup.label.trim().slice(0, 160) : '';
  return {
    pickup: point && label ? { ...point, label } : null,
    quantity: typeof quantity === 'number' && Number.isInteger(quantity) && quantity >= 1 && quantity <= 4 ? quantity : 1,
    gender: gender && GENDER_OPTIONS.some((option) => option.value === gender) ? gender : '',
    note: typeof note === 'string' ? note.slice(0, 500) : '',
  };
}

export function discardGuestBooking(rideId: string, token?: string | null) {
  if (!token) return;
  try {
    const item = storedDraft();
    if (item?.token === token && item.rideId === rideId) sessionStorage.removeItem(storageKey);
  } catch { /* Storage may be blocked by browser settings. */ }
}
