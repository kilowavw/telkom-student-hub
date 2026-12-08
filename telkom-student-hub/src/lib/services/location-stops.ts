import { RideStore } from './ride-store';

interface PendingStop {
  userId: string;
  bookingId: string;
  sessionId: string;
  expiresAt: number;
}

const storageKey = 'telkom-hub.location-stops';
const pending = new Map<string, PendingStop>();
const sending = new Set<string>();
let loaded = false;

function loadPending() {
  if (loaded) return;
  loaded = true;
  try {
    const stored: unknown = JSON.parse(sessionStorage.getItem(storageKey) ?? '[]');
    if (!Array.isArray(stored)) return;
    for (const entry of stored) {
      if (typeof entry?.userId === 'string' && typeof entry.bookingId === 'string' && typeof entry.sessionId === 'string' &&
        typeof entry.expiresAt === 'number' && entry.expiresAt > Date.now()) pending.set(entry.sessionId, entry);
    }
  } catch { /* Keep this tab's queue in memory if storage is unavailable. */ }
}

function savePending() {
  try {
    if (pending.size) sessionStorage.setItem(storageKey, JSON.stringify([...pending.values()]));
    else sessionStorage.removeItem(storageKey);
  } catch { /* Storage can be disabled by the browser. */ }
}

async function sendStop(entry: PendingStop) {
  if (sending.has(entry.sessionId)) return;
  sending.add(entry.sessionId);
  try {
    await RideStore.shareBookingLocation(entry.bookingId, null, entry.sessionId);
    pending.delete(entry.sessionId);
    savePending();
  } catch { /* Retry on reconnect until the server's stored position can no longer be visible. */ }
  finally { sending.delete(entry.sessionId); }
}

export async function stopSharingLocation(userId: string, bookingId: string, sessionId: string) {
  loadPending();
  const entry = { userId, bookingId, sessionId, expiresAt: Date.now() + 120000 };
  pending.set(sessionId, entry);
  savePending();
  await sendStop(entry);
}

export async function retryLocationStops(userId: string) {
  loadPending();
  const now = Date.now();
  const attempts = [];
  for (const entry of pending.values()) {
    if (entry.expiresAt <= now) pending.delete(entry.sessionId);
    else if (entry.userId === userId) attempts.push(sendStop(entry));
  }
  await Promise.all(attempts);
  savePending();
  return [...pending.values()].some((entry) => entry.userId === userId);
}
