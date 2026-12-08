'use client';

import { useEffect, useRef, useState } from 'react';
import type { FeatureCollection, Position } from 'geojson';
import { Maximize2 } from 'lucide-react';
import { CAMPUS, type MapPoint } from '@/lib/map-places';
import { readCampus, readRoadRoute } from '@/lib/routing/map-data-client';
import type { RoadRoute } from '@/lib/routing/local-route';

type Tuple = [lat: number, lng: number];
type Mode = 'loading' | 'road' | 'unavailable' | 'no-pin';

const mapFills: Record<string, string> = { green: '#b9cec2', water: '#9ab9c4', building: '#aabdb3' };
const mapStrokes: Record<string, string> = { road: '#fdfdfa', main: '#fff9eb', stream: '#a0bdc6' };

function draw(canvas: HTMLCanvasElement, map: FeatureCollection | null, from: MapPoint | null, to: MapPoint | null, route: RoadRoute | null) {
  const { width, height } = canvas.getBoundingClientRect();
  if (!width || !height) return;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  const context = canvas.getContext('2d');
  if (!context) return;
  context.scale(ratio, ratio);
  context.lineCap = 'round';
  context.lineJoin = 'round';

  const snapTo = (point: MapPoint): Tuple => [point.lat, point.lng];
  const bounds = [...(route?.points ?? []), ...[from, to].flatMap((item) => item ? [snapTo(item)] : [])];
  const minLat = bounds.length ? Math.min(...bounds.map(([lat]) => lat)) : CAMPUS.lat;
  const maxLat = bounds.length ? Math.max(...bounds.map(([lat]) => lat)) : CAMPUS.lat;
  const minLng = bounds.length ? Math.min(...bounds.map(([, lng]) => lng)) : CAMPUS.lng;
  const maxLng = bounds.length ? Math.max(...bounds.map(([, lng]) => lng)) : CAMPUS.lng;
  const centerLat = (minLat + maxLat) / 2;
  const centerLng = (minLng + maxLng) / 2;
  const lonScale = Math.cos(centerLat * Math.PI / 180);
  const leftEdge = width * .55 + 10;
  const rightEdge = width - 54;
  const scale = Math.min(
    Math.max(36, rightEdge - leftEdge) / Math.max(.001, (maxLng - minLng) * lonScale),
    (height - 63) / Math.max(.001, maxLat - minLat),
  );
  const centerX = (leftEdge + rightEdge) / 2;
  const centerY = height * .5;
  const project = ([lat, lng]: Tuple): [number, number] => [
    centerX + (lng - centerLng) * scale * lonScale,
    centerY - (lat - centerLat) * scale,
  ];
  const trace = (points: Position[]) => {
    points.forEach(([lng, lat], index) => {
      const [x, y] = project([lat, lng]);
      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    });
  };

  context.globalAlpha = .48;
  for (const feature of map?.features ?? []) {
    const kind = String(feature.properties?.kind ?? '');
    const geometry = feature.geometry;
    if (geometry.type === 'LineString' && mapStrokes[kind]) {
      context.beginPath();
      trace(geometry.coordinates);
      context.strokeStyle = mapStrokes[kind];
      context.lineWidth = kind === 'main' ? 2.8 : 1.5;
      context.stroke();
    } else if (geometry.type === 'Polygon' && mapFills[kind]) {
      context.beginPath();
      for (const ring of geometry.coordinates) {
        trace(ring);
        context.closePath();
      }
      context.fillStyle = mapFills[kind];
      context.fill('evenodd');
    }
  }
  context.globalAlpha = 1;
  if (route) {
    context.beginPath();
    route.points.forEach((point, index) => {
      const [x, y] = project(point);
      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    });
    context.strokeStyle = '#fff';
    context.lineWidth = 8;
    context.stroke();
    context.strokeStyle = '#be123c';
    context.lineWidth = 4.5;
    context.stroke();
  }
  const marker = (x: number, y: number, text: string, color: string) => {
    context.beginPath();
    context.arc(x, y, 11, 0, Math.PI * 2);
    context.fillStyle = color;
    context.fill();
    context.strokeStyle = '#fff';
    context.lineWidth = 2;
    context.stroke();
    context.font = 'bold 12px system-ui, sans-serif';
    context.fillStyle = '#fff';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(text, x, y + .5);
  };
  const a = from && project(snapTo(from));
  const b = to && project(snapTo(to));
  if (a && b && Math.hypot(a[0] - b[0], a[1] - b[1]) < 25) {
    const split = (a[0] + b[0]) / 2;
    context.beginPath();
    context.moveTo(split - 13, a[1]);
    context.lineTo(a[0], a[1]);
    context.moveTo(split + 13, b[1]);
    context.lineTo(b[0], b[1]);
    context.lineWidth = 1.5;
    context.strokeStyle = '#66766a';
    context.stroke();
    marker(split - 13, a[1], 'A', '#be123c');
    marker(split + 13, b[1], 'B', '#263b2d');
  } else {
    if (a) marker(...a, 'A', '#be123c');
    if (b) marker(...b, 'B', '#263b2d');
  }
}

interface RoutePreviewProps {
  from: MapPoint | null;
  to: MapPoint | null;
  origin: string;
  destination: string;
  onExpand: () => void;
  localOnly?: boolean;
}

export function RideRoutePreview({ from, to, origin, destination, onExpand, localOnly = false }: RoutePreviewProps) {
  const area = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [route, setRoute] = useState<RoadRoute | null>(null);
  const [ready, setReady] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const hasPins = Boolean(from && to);
  const fromLat = from?.lat;
  const fromLng = from?.lng;
  const toLat = to?.lat;
  const toLng = to?.lng;

  useEffect(() => {
    const panel = area.current;
    if (!panel) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setReady(true);
        observer.disconnect();
      }
    }, { rootMargin: '110px' });
    observer.observe(panel);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!ready || !canvas.current) return;
    let active = true;
    const element = canvas.current;
    const pickup = fromLat === undefined || fromLng === undefined ? null : { lat: fromLat, lng: fromLng };
    const dropoff = toLat === undefined || toLng === undefined ? null : { lat: toLat, lng: toLng };
    let geography: FeatureCollection | null = null;
    let path: RoadRoute | null = null;
    const render = () => { if (active) draw(element, geography, pickup, dropoff, path); };
    const observer = new ResizeObserver(render);
    observer.observe(element);
    void readCampus().then((data) => { geography = data; render(); }).catch(() => {});
    if (pickup && dropoff) {
      void readRoadRoute(pickup, dropoff, localOnly).then((result) => {
        if (!active) return;
        path = result;
        setRoute(result);
        setLoaded(true);
        render();
      });
    }
    return () => { active = false; observer.disconnect(); };
  }, [fromLat, fromLng, ready, toLat, toLng, localOnly]);

  const mode: Mode = !hasPins ? 'no-pin' : !loaded ? 'loading' : route ? 'road' : 'unavailable';
  const status = mode === 'road' && route ? (route.distance < 1000
    ? Math.round(route.distance) + ' m'
    : (route.distance / 1000).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' km')
    : mode === 'unavailable' ? 'Rute jalan tidak tersedia'
    : mode === 'no-pin' ? 'Pin belum lengkap' : 'Memuat rute…';

  return (
    <div ref={area} className="ride-route-preview" data-route={mode}>
      <canvas ref={canvas} className="ride-route-art" aria-hidden="true" />
      <div className="ride-route-itinerary">
        <ol className="ride-route-stops" aria-label="Urutan titik perjalanan">
          <li><span className="stop-letter stop-letter-a">A</span><span><small>Titik jemput</small><strong>{origin}</strong></span></li>
          <li><span className="stop-letter stop-letter-b">B</span><span><small>Tujuan</small><strong>{destination}</strong></span></li>
        </ol>
        <p className="ride-route-status" aria-live="polite">{status}</p>
      </div>
      <button type="button" onClick={onExpand} className="ride-route-expand"
        aria-label={'Perbesar peta dari ' + origin + ' ke ' + destination} title="Perbesar peta"><Maximize2 className="h-4 w-4" /></button>
      <a className="ride-route-credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a>
    </div>
  );
}
