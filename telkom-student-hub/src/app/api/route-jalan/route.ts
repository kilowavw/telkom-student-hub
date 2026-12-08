import { mapPoint, type MapPoint } from '@/lib/map-places';
import { localRoute, type RoadRoute } from '@/lib/routing/local-route';

const provider = process.env.OSRM_URL?.replace(/\/+$/, '');
const profile = process.env.OSRM_PROFILE ?? 'driving';
const noStore = { 'Cache-Control': 'private, no-store' };

function readPoint(raw: unknown): MapPoint | null {
  if (!raw || typeof raw !== 'object' || !('lat' in raw) || !('lng' in raw)) return null;
  if (typeof raw.lat !== 'number' || typeof raw.lng !== 'number') return null;
  const point = mapPoint(raw.lat, raw.lng);
  return point && point.lat >= -7.3 && point.lat <= -6.65 && point.lng >= 107.3 && point.lng <= 108.0 ? point : null;
}

async function externalRoute(from: MapPoint, to: MapPoint): Promise<RoadRoute | null> {
  if (!provider) return null;
  const coordinate = (point: MapPoint) => point.lng.toFixed(5) + ',' + point.lat.toFixed(5);
  const url = provider + '/route/v1/' + encodeURIComponent(profile) + '/' + coordinate(from) + ';' + coordinate(to)
    + '?overview=simplified&geometries=geojson&radiuses=125;125';
  const token = process.env.OSRM_BEARER_TOKEN;
  try {
    const response = await fetch(url, {
      cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(4000),
      headers: token ? { Authorization: 'Bearer ' + token } : {},
    });
    if (!response.ok) return null;
    const data = await response.json() as { routes?: { distance: number; duration: number; geometry: { coordinates: [number, number][] } }[] };
    const route = data.routes?.[0];
    if (!route || !Array.isArray(route.geometry?.coordinates) || route.geometry.coordinates.length < 2
      || route.geometry.coordinates.length > 10000 || !Number.isFinite(route.distance) || !Number.isFinite(route.duration)) return null;
    const points = route.geometry.coordinates.map(([lng, lat]): [number, number] => [lat, lng]);
    if (points.some(([lat, lng]) => !mapPoint(lat, lng))) return null;
    return { points, distance: route.distance, duration: route.duration };
  } catch { return null; }
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as { from?: unknown; to?: unknown; localOnly?: boolean } | null;
  const from = readPoint(body?.from);
  const to = readPoint(body?.to);
  if (!from || !to) return Response.json({ route: null }, { status: 400, headers: noStore });
  const route = localRoute(from, to) ?? (body?.localOnly ? null : await externalRoute(from, to));
  return Response.json({ route }, { headers: noStore });
}
