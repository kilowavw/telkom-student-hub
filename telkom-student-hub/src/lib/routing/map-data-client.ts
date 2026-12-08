import type { FeatureCollection } from 'geojson';
import type { MapPoint } from '@/lib/map-places';
import type { RoadRoute } from './local-route';

let campusData: Promise<FeatureCollection> | undefined;
const routes = new Map<string, { result: Promise<RoadRoute | null>; expiresAt: number }>();

export function readCampus() {
  campusData ??= fetch('/campus-map.json').then(async (response) => {
    if (!response.ok) throw new Error('Peta kampus gagal dimuat.');
    return response.json() as Promise<FeatureCollection>;
  }).catch((error) => {
    campusData = undefined;
    throw error;
  });
  return campusData;
}

export function readRoadRoute(from: MapPoint, to: MapPoint, localOnly = false): Promise<RoadRoute | null> {
  const key = [from.lat, from.lng, to.lat, to.lng].map((value) => value.toFixed(6)).join(',') + ':' + Number(localOnly);
  const existing = routes.get(key);
  if (existing && existing.expiresAt > Date.now()) return existing.result;
  const result = fetch('/api/route-jalan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(6500),
    body: JSON.stringify({ from, to, localOnly }),
  }).then(async (response) => {
    const body = response.ok ? await response.json() as { route: RoadRoute | null } : null;
    return body?.route ?? null;
  }).catch(() => null);

  routes.delete(key);
  if (routes.size >= 60) {
    const oldest = routes.keys().next().value;
    if (oldest) routes.delete(oldest);
  }
  const entry = { result, expiresAt: Date.now() + 15000 };
  routes.set(key, entry);
  void result.then((route) => { if (route) entry.expiresAt = Date.now() + 10 * 60 * 1000; });
  return result;
}
