'use client';

import { useEffect, useRef, useState } from 'react';
import type * as Leaflet from 'leaflet';
import { Box, Crosshair, LocateFixed, MapPin, Minus, Plus } from 'lucide-react';
import { CAMPUS, knownPoint, mapDistanceMeters, type MapPoint } from '@/lib/map-places';
import type { RoadRoute } from '@/lib/routing/local-route';
import { readCampus, readRoadRoute } from '@/lib/routing/map-data-client';

export type { MapPoint } from '@/lib/map-places';

type Target = 'origin' | 'destination';

interface RideMapProps {
  origin?: string;
  destination?: string;
  originPoint?: MapPoint | null;
  destinationPoint?: MapPoint | null;
  activeTarget?: Target;
  onSelectPoint?: (target: Target, address: string, point: MapPoint) => void;
  className?: string;
  initialTilt?: boolean;
  pinLabel?: string;
  sharedLocations?: { role: 'driver' | 'passenger'; point: MapPoint }[];
  vehicleType?: 'Motor' | 'Mobil';
  localRoutingOnly?: boolean;
  showPickupRoute?: boolean;
}

const CAMPUS_BOUNDS: Leaflet.LatLngBoundsLiteral[] = [
  [[-6.979, 107.624], [-6.969, 107.636]],
  [[-6.971, 107.628], [-6.956, 107.646]],
];
const CARTO_KEY = process.env.NEXT_PUBLIC_CARTO_KEY;
const routePadding: Leaflet.FitBoundsOptions = { paddingTopLeft: [46, 80], paddingBottomRight: [46, 54], maxZoom: 17, animate: false };

const campusStyles: Record<string, Leaflet.PathOptions> = {
  green: { stroke: false, fillColor: '#bdccc5', fillOpacity: 1 },
  water: { stroke: false, fillColor: '#9dbbc5', fillOpacity: 1 },
  stream: { color: '#9dbbc5', weight: 3, opacity: 1 },
  road: { color: '#f8f8f2', weight: 3.5, opacity: 1 },
  main: { color: '#fff8e7', weight: 6, opacity: 1 },
  building: { color: '#b1bbb8', weight: 0.65, fillColor: '#c5ceca', fillOpacity: 1 },
};

function tooltip(text: string) {
  const node = document.createElement('span');
  node.textContent = text;
  return node;
}

function drawRoad(L: typeof Leaflet, layer: Leaflet.LayerGroup, road: RoadRoute, from: MapPoint, to: MapPoint, pickup = false) {
  const color = pickup ? '#155e75' : '#9f1239';
  const [firstLat, firstLng] = road.points[0];
  const [lastLat, lastLng] = road.points[road.points.length - 1];
  for (const [point, roadEnd] of [[from, { lat: firstLat, lng: firstLng }], [to, { lat: lastLat, lng: lastLng }]]) {
    if (mapDistanceMeters(point, roadEnd) > 10) {
      L.polyline([point, roadEnd], { color, weight: 3, dashArray: '1 6', lineCap: 'round', interactive: false }).addTo(layer);
    }
  }
  L.polyline(road.points, { color: '#fff', weight: 9, opacity: .92, interactive: false }).addTo(layer);
  return L.polyline(road.points, {
    color, weight: 5.5, lineCap: 'round', lineJoin: 'round', interactive: false,
    className: pickup ? 'ride-map-pickup-route' : 'ride-map-trip-route',
  }).addTo(layer);
}

export function RideMap({
  origin = '', destination = '', originPoint, destinationPoint, activeTarget = 'origin',
  onSelectPoint, className = '', initialTilt = false, pinLabel, sharedLocations, vehicleType, localRoutingOnly = false,
  showPickupRoute = false,
}: RideMapProps) {
  const element = useRef<HTMLDivElement>(null);
  const map = useRef<Leaflet.Map | null>(null);
  const leaflet = useRef<typeof Leaflet | null>(null);
  const gpsLayer = useRef<Leaflet.LayerGroup | null>(null);
  const driverRevealed = useRef(false);
  const pickupFramed = useRef(false);
  const liveMarkers = useRef<{ layer: Leaflet.LayerGroup; driver?: Leaflet.Marker; passenger?: Leaflet.CircleMarker; type?: 'Motor' | 'Mobil' } | null>(null);
  const callback = useRef(onSelectPoint);
  const target = useRef(activeTarget);
  const tiltedRef = useRef(initialTilt);
  const geoRequest = useRef(0);
  const [ready, setReady] = useState(false);
  const [tilted, setTilted] = useState(initialTilt);
  const [status, setStatus] = useState('');
  const [tilesUnavailable, setTilesUnavailable] = useState(false);
  const [locating, setLocating] = useState(false);
  const [gps, setGps] = useState<MapPoint | null>(null);
  const [route, setRoute] = useState<RoadRoute | null>(null);
  const [routeState, setRouteState] = useState<'idle' | 'loading' | 'unavailable' | 'ready'>('idle');
  const [pickupRoute, setPickupRoute] = useState<RoadRoute | null>();

  const editing = Boolean(onSelectPoint);
  const onlyLocal = editing || localRoutingOnly;
  const from = originPoint ?? knownPoint(origin);
  const to = destinationPoint ?? knownPoint(destination);
  const fromLat = from?.lat;
  const fromLng = from?.lng;
  const toLat = to?.lat;
  const toLng = to?.lng;
  const driverLocation = sharedLocations?.find((item) => item.role === 'driver');
  const driverLat = driverLocation?.point.lat;
  const driverLng = driverLocation?.point.lng;
  const showApproach = Boolean(showPickupRoute && driverLocation && from && mapDistanceMeters(driverLocation.point, from) >= 8);

  useEffect(() => {
    callback.current = onSelectPoint;
    target.current = activeTarget;
    tiltedRef.current = tilted;
  }, [activeTarget, onSelectPoint, tilted]);

  useEffect(() => {
    let active = true;
    let resized: ResizeObserver | undefined;
    let instance: Leaflet.Map | undefined;
    void import('leaflet').then((L) => {
      if (!active || !element.current) return;
      leaflet.current = L;
      const current = L.map(element.current, {
        zoomControl: false, attributionControl: false, scrollWheelZoom: false, minZoom: 5, maxZoom: 19,
      }).setView([CAMPUS.lat, CAMPUS.lng], 16);
      map.current = instance = current;
      current.createPane('campus').style.zIndex = '310';
      current.createPane('buildings').classList.add('campus-buildings');
      current.getPane('buildings')!.style.zIndex = '320';

      const tileUrl = CARTO_KEY
        ? 'https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png?key=' + encodeURIComponent(CARTO_KEY)
        : 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
      const tiles = L.tileLayer(tileUrl, { maxZoom: 19, keepBuffer: 1, updateWhenIdle: true });
      let local: Leaflet.GeoJSON | undefined;
      let buildings: Leaflet.GeoJSON | undefined;
      function updateBase() {
        const useCampus = Boolean(local && current.getZoom() >= 15 && CAMPUS_BOUNDS.some((bounds) => L.latLngBounds(bounds).contains(current.getCenter())));
        if (useCampus && local && buildings) {
          current.removeLayer(tiles);
          local.addTo(current);
          buildings.addTo(current);
          setTilesUnavailable(false);
        } else {
          if (local) current.removeLayer(local);
          if (buildings) current.removeLayer(buildings);
          tiles.addTo(current);
        }
      }
      tiles.on('tileerror', () => { if (active) setTilesUnavailable(true); });
      current.on('moveend', updateBase);
      current.on('click', (event: Leaflet.LeafletMouseEvent) => {
        if (!callback.current || tiltedRef.current) return;
        const point = { lat: event.latlng.lat, lng: event.latlng.lng };
        const label = point.lat.toFixed(5) + ', ' + point.lng.toFixed(5);
        callback.current(target.current, label, point);
      });
      resized = new ResizeObserver(() => current.invalidateSize({ pan: false }));
      resized.observe(element.current);
      return readCampus().then((geojson) => {
        if (!active) return;
        local = L.geoJSON(geojson, { pane: 'campus', interactive: false,
          filter: (feature) => feature.properties.kind !== 'building',
          style: (feature) => campusStyles[feature?.properties?.kind ?? 'road'] });
        buildings = L.geoJSON(geojson, { pane: 'buildings', interactive: false,
          filter: (feature) => feature.properties.kind === 'building', style: campusStyles.building });
        updateBase();
        setReady(true);
      }).catch(() => {
        if (!active) return;
        updateBase();
        setReady(true);
      });
    }).catch(() => { if (active) setStatus('Peta gagal dibuka. Muat ulang halaman untuk mencoba lagi.'); });

    return () => {
      active = false;
      geoRequest.current += 1;
      resized?.disconnect();
      instance?.remove();
      liveMarkers.current = null;
      map.current = null;
    };
  }, []);

  useEffect(() => {
    const current = map.current;
    if (!ready || !current) return;
    for (const handler of [current.dragging, current.touchZoom, current.doubleClickZoom, current.boxZoom, current.keyboard]) {
      if (tilted) handler.disable();
      else handler.enable();
    }
  }, [ready, tilted]);

  useEffect(() => {
    const current = map.current;
    const L = leaflet.current;
    if (!ready || !current || !L) return;
    const layer = L.layerGroup().addTo(current);
    const controller = new AbortController();
    const originPoint = fromLat === undefined || fromLng === undefined ? null : L.latLng(fromLat, fromLng);
    const destinationPoint = toLat === undefined || toLng === undefined ? null : L.latLng(toLat, toLng);
    const marker = (point: Leaflet.LatLng, label: string, isStart: boolean) => {
      const icon = L.divIcon({
        className: 'ride-map-marker-wrap',
        html: '<span class="ride-map-marker ' + (isStart ? 'marker-start' : 'marker-finish') + '">' + (isStart ? 'A' : 'B') + '</span>',
        iconSize: [28, 28], iconAnchor: [14, 24],
      });
      L.marker(point, { icon, keyboard: false, title: label }).bindTooltip(tooltip(label), { direction: 'top', offset: [0, -24] }).addTo(layer);
    };
    if (originPoint) marker(originPoint, origin || 'Titik jemput', true);
    if (destinationPoint) marker(destinationPoint, destination || 'Tujuan', false);
    if (originPoint && destinationPoint) {
      const bounds = L.latLngBounds([originPoint, destinationPoint]);
      current.fitBounds(bounds, routePadding);
      const draw = (road: RoadRoute | null) => {
        if (controller.signal.aborted) return;
        setRoute(road);
        setRouteState(road ? 'ready' : 'unavailable');
        if (!road) return;
        const line = drawRoad(L, layer, road, originPoint, destinationPoint);
        current.fitBounds(bounds.extend(line.getBounds()), routePadding);
      };
      const timer = window.setTimeout(() => {
        if (controller.signal.aborted) return;
        setRouteState('loading');
        void readRoadRoute(originPoint, destinationPoint, onlyLocal).then(draw);
      }, editing ? 320 : 0);
      controller.signal.addEventListener('abort', () => window.clearTimeout(timer), { once: true });
    } else {
      queueMicrotask(() => { if (!controller.signal.aborted) { setRoute(null); setRouteState('idle'); } });
      const selected = originPoint ?? destinationPoint;
      if (selected) current.setView(selected, 16, { animate: false });
    }
    return () => { controller.abort(); layer.remove(); };
  }, [ready, fromLat, fromLng, toLat, toLng, origin, destination, editing, onlyLocal]);

  useEffect(() => {
    const L = leaflet.current;
    const current = map.current;
    if (!ready || !L || !current) return;
    if (!liveMarkers.current && !sharedLocations?.length) return;
    const markers = liveMarkers.current ??= { layer: L.layerGroup().addTo(current) };
    if (!driverLocation) driverRevealed.current = false;
    if (!driverRevealed.current && driverLocation && fromLat !== undefined && fromLng !== undefined && toLat === undefined) {
      driverRevealed.current = true;
      current.fitBounds([[fromLat, fromLng], [driverLocation.point.lat, driverLocation.point.lng]], { padding: [40, 50], maxZoom: 16, animate: false });
    }
    if (driverLocation && markers.driver && markers.type === vehicleType) {
      markers.driver.setLatLng(driverLocation.point);
    } else {
      if (markers.driver) markers.layer.removeLayer(markers.driver);
      markers.driver = undefined;
      markers.type = vehicleType;
      if (driverLocation) {
        const vehicleClass = vehicleType === 'Motor' ? 'vehicle-marker-motor' : 'vehicle-marker-car';
        const icon = L.divIcon({ className: 'vehicle-marker-frame', iconSize: [38, 38], iconAnchor: [19, 19],
          html: '<span class="vehicle-marker ' + vehicleClass + '"></span>' });
        markers.driver = L.marker(driverLocation.point, { icon, title: 'Posisi pengemudi', alt: 'Posisi pengemudi', zIndexOffset: 300 })
          .bindTooltip((vehicleType ?? 'Kendaraan') + ' · posisi pengemudi').addTo(markers.layer);
      }
    }
    const passenger = sharedLocations?.find((item) => item.role === 'passenger');
    if (passenger && markers.passenger) {
      markers.passenger.setLatLng(passenger.point);
    } else if (passenger) {
      markers.passenger = L.circleMarker(passenger.point, { radius: 7, fillOpacity: 1, color: 'white', weight: 3,
        fillColor: '#197c56' }).bindTooltip('Posisi penumpang').addTo(markers.layer);
    } else if (markers.passenger) {
      markers.layer.removeLayer(markers.passenger);
      markers.passenger = undefined;
    }
  }, [ready, driverLocation, sharedLocations, vehicleType, fromLat, fromLng, toLat]);

  useEffect(() => {
    const L = leaflet.current;
    const current = map.current;
    if (!showApproach) pickupFramed.current = false;
    if (!ready || !L || !current || !showApproach || driverLat === undefined || driverLng === undefined || fromLat === undefined || fromLng === undefined) return;

    let active = true;
    const start = { lat: driverLat, lng: driverLng };
    const pickup = { lat: fromLat, lng: fromLng };
    const layer = L.layerGroup().addTo(current);
    // The local graph is loaded on demand. Live GPS coordinates stay in this browser for routing.
    void import('@/lib/routing/local-route').then(({ localRoute }) => {
      if (!active) return;
      const road = localRoute(start, pickup);
      setPickupRoute(road);
      if (!road) return;
      const line = drawRoad(L, layer, road, start, pickup, true);
      if (!pickupFramed.current) {
        pickupFramed.current = true;
        current.fitBounds(line.getBounds().extend(start).extend(pickup), routePadding);
      }
    }).catch(() => {
      if (!active) return;
      setPickupRoute(null);
    });

    return () => { active = false; layer.remove(); };
  }, [ready, showApproach, driverLat, driverLng, fromLat, fromLng]);

  function locate() {
    if (!navigator.geolocation || !window.isSecureContext) {
      setStatus('GPS membutuhkan HTTPS dan browser yang mendukung lokasi.');
      return;
    }
    const id = ++geoRequest.current;
    setLocating(true);
    setStatus('');
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      const L = leaflet.current;
      const current = map.current;
      if (id !== geoRequest.current || !L || !current) return;
      const point = { lat: coords.latitude, lng: coords.longitude };
      gpsLayer.current?.remove();
      gpsLayer.current = L.layerGroup([
        L.circle(point, { radius: coords.accuracy, color: '#2563a1', weight: 1, fillOpacity: 0.10, interactive: false }),
        L.circleMarker(point, { radius: 7, weight: 3, color: '#fff', fillColor: '#2563a1', fillOpacity: 1, interactive: false }),
      ]).addTo(current);
      setGps(point);
      setLocating(false);
      setTilted(false);
      current.setView(point, 16, { animate: false });
      setStatus('Lokasi ditemukan · akurasi ±' + Math.round(coords.accuracy) + ' m');
    }, (error) => {
      if (id !== geoRequest.current) return;
      setLocating(false);
      setStatus(error.code === 1 ? 'Izin lokasi ditolak. Aktifkan izin di browser atau pilih titik manual.'
        : 'Lokasi belum ditemukan. Coba lagi atau pilih titik manual.');
    }, { enableHighAccuracy: false, timeout: 8000, maximumAge: 30000 });
  }

  const visibleRoute = showApproach ? pickupRoute : routeState === 'ready' ? route : null;
  const distanceText = !visibleRoute ? '' : visibleRoute.distance >= 1000
    ? (visibleRoute.distance / 1000).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' km'
    : Math.round(visibleRoute.distance) + ' m';

  return (
    <div className={'ride-map ' + (tilted ? 'ride-map--tilted ' : '') + className} role="region" aria-label="Peta perjalanan">
      <div ref={element} className="ride-map-canvas" aria-label={tilted ? 'Pratinjau peta perspektif 3D' : 'Peta 2D interaktif'} />
      {!ready && <div className="map-loading" role="status"><MapPin className="h-5 w-5" />{status || 'Memuat peta kampus…'}</div>}
      <div className="map-caption"><MapPin className="h-4 w-4 text-rose-700" aria-hidden />{showApproach ? 'Rute ke titik jemput' : pinLabel ?? (origin && destination ? 'Rute perjalanan' : origin ? 'Titik jemput' : 'Telkom University')}</div>
      <div className="map-controls">
        <button type="button" disabled={!ready} aria-pressed={tilted} onClick={() => setTilted(!tilted)} title="Ubah perspektif peta"><Box className="h-4 w-4" aria-hidden />{tilted ? '3D' : '2D'}</button>
        {sharedLocations?.length ? <button type="button" aria-label="Lihat semua posisi" title="Lihat semua posisi" onClick={() => {
          const current = map.current;
          const L = leaflet.current;
          if (!current || !L) return;
          const points = sharedLocations.map((item) => item.point);
          if (from) points.push(from);
          if (to) points.push(to);
          setTilted(false);
          const bounds = L.latLngBounds(points);
          if (visibleRoute) bounds.extend(L.latLngBounds(visibleRoute.points));
          current.fitBounds(bounds, routePadding);
        }}><LocateFixed className="h-4 w-4" /></button> : null}
        <button type="button" disabled={!ready || locating} onClick={locate} aria-label="Lokasi saya" title="Lokasi saya"><Crosshair className={'h-4 w-4 ' + (locating ? 'animate-pulse' : '')} /></button>
      </div>
      <div className="map-zoom">
        <button type="button" disabled={!ready} onClick={() => map.current?.zoomIn()} aria-label="Perbesar peta"><Plus className="h-4 w-4" /></button>
        <button type="button" disabled={!ready} onClick={() => map.current?.zoomOut()} aria-label="Perkecil peta"><Minus className="h-4 w-4" /></button>
      </div>
      {ready && <div className="map-notes">
        {!showApproach && routeState === 'loading' && <span className="map-note" role="status">Mencari rute jalan…</span>}
        {visibleRoute && <span className="map-note">{distanceText} · ±{Math.max(1, Math.round(visibleRoute.duration / 60))} menit</span>}
        {showApproach ? pickupRoute === null && <span className="map-note">Rute jemput belum tersedia</span>
          : routeState === 'unavailable' && <span className="map-note">Rute jalan belum tersedia</span>}
        {onSelectPoint && <span className="map-note">{tilted ? 'Gunakan mode 2D untuk memilih titik' : 'Ketuk peta untuk memilih ' + (activeTarget === 'origin' ? 'titik jemput' : 'tujuan')}</span>}
        {gps && onSelectPoint && <button type="button" className="map-note map-note--button" onClick={() => {
          onSelectPoint(activeTarget, gps.lat.toFixed(5) + ', ' + gps.lng.toFixed(5), gps);
        }}><LocateFixed className="h-4 w-4" />Pilih titik GPS</button>}
        {(status || tilesUnavailable) && <p className="map-note" role="status">{status || 'Peta latar area ini sedang tidak tersedia.'}</p>}
      </div>}
      <div className="map-attribution">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>{CARTO_KEY && <> · <a href="https://carto.com/attribution/" target="_blank" rel="noreferrer">CARTO</a></>}</div>
    </div>
  );
}
