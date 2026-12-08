import network from './campus-roads.json';
import type { MapPoint } from '@/lib/map-places';

export interface RoadRoute {
  points: [number, number][];
  distance: number;
  duration: number;
}

const points = network.coords.map(([lat, lng]) => ({ lat, lng }));
const edges: { to: number; meters: number }[][] = points.map(() => []);
const latitudeScale = 111195;
const longitudeScale = 110365;

function meters(a: MapPoint, b: MapPoint) {
  return Math.hypot((a.lat - b.lat) * latitudeScale, (a.lng - b.lng) * longitudeScale);
}

const roads = network.segments.map(([a, b, oneWay]) => {
  const length = meters(points[a], points[b]);
  edges[a].push({ to: b, meters: length });
  if (!oneWay) edges[b].push({ to: a, meters: length });
  return { a, b, length, oneWay: Boolean(oneWay) };
});

function snap(point: MapPoint) {
  const candidates = roads.flatMap((road) => {
    const a = points[road.a];
    const b = points[road.b];
    const dx = (b.lng - a.lng) * longitudeScale;
    const dy = (b.lat - a.lat) * latitudeScale;
    const dot = (point.lng - a.lng) * longitudeScale * dx + (point.lat - a.lat) * latitudeScale * dy;
    const t = Math.max(0, Math.min(1, dot / (dx * dx + dy * dy)));
    const closest = { lat: a.lat + t * (b.lat - a.lat), lng: a.lng + t * (b.lng - a.lng) };
    const offset = meters(point, closest);
    return offset <= 110 ? [{ road, t, closest, offset }] : [];
  }).sort((a, b) => a.offset - b.offset);
  return candidates.slice(0, 4).filter(({ offset }) => offset < candidates[0].offset + 24);
}

export function localRoute(from: MapPoint, to: MapPoint): RoadRoute | null {
  const starts = snap(from);
  const ends = snap(to);
  if (!starts.length || !ends.length || meters(from, to) < 8) return null;

  const cost = new Float64Array(points.length).fill(Infinity);
  const visit = new Uint8Array(points.length);
  const predecessor = new Int32Array(points.length).fill(-1);
  const departure = new Int32Array(points.length).fill(-1);
  const destinations = new Map<number, { end: number; cost: number }[]>();
  let best: { start: number; end: number; node: number; cost: number } | null = null;

  starts.forEach(({ road, t, offset }, start) => {
    const offer = (node: number, value: number) => {
      if (value < cost[node]) { cost[node] = value; departure[node] = start; }
    };
    offer(road.b, (1 - t) * road.length + offset * 3);
    if (!road.oneWay || t === 0) offer(road.a, t * road.length + offset * 3);
  });
  ends.forEach(({ road, t, offset }, end) => {
    const add = (node: number, value: number) => {
      const existing = destinations.get(node) ?? [];
      existing.push({ end, cost: value });
      destinations.set(node, existing);
    };
    add(road.a, t * road.length + offset * 3);
    if (!road.oneWay || t === 1) add(road.b, (1 - t) * road.length + offset * 3);
    starts.forEach((start, index) => {
      if (start.road !== road || (road.oneWay && t < start.t)) return;
      const total = Math.abs(start.t - t) * road.length + 3 * (start.offset + offset);
      if (!best || total < best.cost) best = { start: index, end, node: -1, cost: total };
    });
  });

  while (true) {
    let node = -1;
    let cheapest: number = best?.cost ?? Infinity;
    for (let i = 0; i < cost.length; i += 1) {
      if (!visit[i] && cost[i] < cheapest) { node = i; cheapest = cost[i]; }
    }
    if (node < 0) break;
    visit[node] = 1;
    for (const dest of destinations.get(node) ?? []) {
      const total = cheapest + dest.cost;
      if (!best || total < best.cost) best = { start: departure[node], end: dest.end, node, cost: total };
    }
    for (const edge of edges[node]) {
      const alternative = cheapest + edge.meters;
      if (alternative < cost[edge.to]) {
        cost[edge.to] = alternative;
        departure[edge.to] = departure[node];
        predecessor[edge.to] = node;
      }
    }
  }

  if (!best) return null;
  const path = [ends[best.end].closest];
  for (let node = best.node; node !== -1; node = predecessor[node]) path.push(points[node]);
  path.push(starts[best.start].closest);
  path.reverse();
  const distance = Math.round(path.reduce((sum, point, index) => index ? sum + meters(path[index - 1], point) : sum, 0));
  if (distance < 1) return null;
  return { points: path.map(({ lat, lng }) => [lat, lng]), distance, duration: Math.round(distance / (20000 / 3600)) };
}
