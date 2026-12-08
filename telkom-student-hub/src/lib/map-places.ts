export interface MapPoint {
  lat: number;
  lng: number;
}

export type PickupPoint = MapPoint & { label: string };
export const MAX_PICKUP_GPS_ACCURACY_M = 150;

export const CAMPUS: MapPoint = { lat: -6.9748, lng: 107.6301 };
export const SUKABIRUS: MapPoint = { lat: -6.9727711, lng: 107.6339247 };
export const CAMPUS_GATE: MapPoint = { lat: -6.9739614, lng: 107.6326403 };
export const TRANSMART: MapPoint = { lat: -6.9672094, lng: 107.6376602 };
const TULT: MapPoint = { lat: -6.968943, lng: 107.628112 };

const places: Array<{ point: PickupPoint; area: string; aliases: string }> = [
  { point: { ...CAMPUS, label: 'Telkom University' }, area: 'Dayeuhkolot, Kabupaten Bandung', aliases: 'kampus tel u telu' },
  { point: { ...CAMPUS_GATE, label: 'Gerbang 3 Telkom University' }, area: 'Sukapura, Kabupaten Bandung', aliases: 'gerbang 3 tel u telu' },
  { point: { ...SUKABIRUS, label: 'Jalan Sukabirus' }, area: 'Dayeuhkolot, Kabupaten Bandung', aliases: 'sukabirus kos kosan' },
  { point: { ...TRANSMART, label: 'Transmart Buahbatu' }, area: 'Bojongsoang, Kabupaten Bandung', aliases: 'transmart buah batu' },
  { point: { ...TULT, label: 'Telkom University Landmark Tower' }, area: 'Dayeuhkolot, Kabupaten Bandung', aliases: 'tult tel u telu' },
  { point: { lat: -6.9147, lng: 107.6028, label: 'Stasiun Bandung' }, area: 'Kebon Kawung, Kota Bandung', aliases: 'kereta kebon kawung' },
  { point: { lat: -6.977, lng: 107.695, label: 'Stasiun Tegalluar Summarecon' }, area: 'Kabupaten Bandung', aliases: 'whoosh tegalluar' },
  { point: { lat: -6.9265, lng: 107.6364, label: 'Trans Studio Mall Bandung' }, area: 'Gatot Subroto, Kota Bandung', aliases: 'tsm trans studio' },
  { point: { lat: -6.9218, lng: 107.6071, label: 'Alun-Alun Bandung' }, area: 'Asia Afrika, Kota Bandung', aliases: 'alun alun asia afrika' },
  { point: { lat: -6.973977, lng: 107.630481, label: 'Gedung Bangkit' }, area: 'Telkom University', aliases: 'rektorat' },
  { point: { lat: -6.974933, lng: 107.629961, label: 'Gedung Tokong Nanas' }, area: 'Telkom University', aliases: 'gku' },
  { point: { lat: -6.975715, lng: 107.632093, label: 'Masjid Syamsul Ulum' }, area: 'Telkom University', aliases: 'mesjid msu' },
  { point: { lat: -6.97144, lng: 107.632048, label: 'Fakultas Ekonomi dan Bisnis' }, area: 'Telkom University', aliases: 'feb' },
  { point: { lat: -6.973215, lng: 107.63253, label: 'Fakultas Ilmu Terapan' }, area: 'Telkom University', aliases: 'fit' },
  { point: { lat: -6.972074, lng: 107.631362, label: 'Fakultas Industri Kreatif' }, area: 'Telkom University', aliases: 'fik' },
  { point: { lat: -6.971884, lng: 107.632592, label: 'Fakultas Komunikasi dan Ilmu Sosial' }, area: 'Telkom University', aliases: 'fkis' },
  { point: { lat: -6.973406, lng: 107.629342, label: 'Poliklinik Telkom University' }, area: 'Dayeuhkolot, Kabupaten Bandung', aliases: 'poliklinik telu' },
  { point: { lat: -6.97495, lng: 107.624111, label: 'Politeknik Pariwisata NHI Bandung' }, area: 'Dayeuhkolot, Kabupaten Bandung', aliases: 'poltekpar nhi' },
  { point: { lat: -6.973311, lng: 107.626547, label: 'SMA Telkom Bandung' }, area: 'Dayeuhkolot, Kabupaten Bandung', aliases: 'sekolah' },
  { point: { lat: -6.974931, lng: 107.636201, label: 'Oetomo Hospital' }, area: 'Bojongsoang, Kabupaten Bandung', aliases: 'rs rumah sakit oetomo' },
  { point: { lat: -6.974988, lng: 107.635672, label: 'Halte Podomoro' }, area: 'Bojongsoang, Kabupaten Bandung', aliases: 'bus podomoro' },
  { point: { lat: -6.969436, lng: 107.635417, label: 'Puskesmas Bojongsoang' }, area: 'Kabupaten Bandung', aliases: 'klinik' },
  { point: { lat: -6.96806, lng: 107.636963, label: 'YOGYA Bojongsoang' }, area: 'Kabupaten Bandung', aliases: 'supermarket toserba jogja' },
  { point: { lat: -6.965731, lng: 107.63796, label: 'Halte Cipagalo' }, area: 'Bojongsoang, Kabupaten Bandung', aliases: 'bus' },
  { point: { lat: -6.957566, lng: 107.63235, label: 'Batununggal Molek Park' }, area: 'Bandung Kidul, Kota Bandung', aliases: 'taman batu nunggal' },
];

function normalizePlace(text: string) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export function findPlaceSuggestions(query: string) {
  const terms = normalizePlace(query).split(' ').filter(Boolean);
  return places.filter(({ point, area, aliases }) => {
    const text = normalizePlace([point.label, area, aliases].join(' '));
    return terms.every((term) => text.includes(term));
  }).slice(0, 5);
}

export function exactPlace(label: string) {
  return places.find(({ point }) => normalizePlace(point.label) === normalizePlace(label))?.point ?? null;
}

const landmarks: Array<[RegExp, MapPoint]> = [
  [/sukabirus/i, SUKABIRUS],
  [/sukapura/i, { lat: -6.982, lng: 107.632 }],
  [/dayeuhkolot/i, { lat: -6.987, lng: 107.622 }],
  [/tult/i, TULT],
  [/telkom|kampus/i, CAMPUS_GATE],
  [/stasiun bandung/i, { lat: -6.9147, lng: 107.6028 }],
  [/buah\s*batu/i, TRANSMART],
  [/tegalluar|whoosh/i, { lat: -6.977, lng: 107.695 }],
  [/trans studio|tsm/i, { lat: -6.9265, lng: 107.6364 }],
  [/gedebage/i, { lat: -6.9479, lng: 107.699 }],
  [/alun.?alun bandung/i, { lat: -6.9218, lng: 107.6071 }],
];

export function knownPoint(text: string) {
  return exactPlace(text) ?? landmarks.find(([pattern]) => pattern.test(text))?.[1] ?? null;
}

export function mapDistanceMeters(from: MapPoint, to: MapPoint) {
  const rad = Math.PI / 180;
  const lat = Math.sin((to.lat - from.lat) * rad / 2);
  const lng = Math.sin((to.lng - from.lng) * rad / 2);
  return 12742000 * Math.asin(Math.min(1, Math.sqrt(lat * lat + Math.cos(from.lat * rad) * Math.cos(to.lat * rad) * lng * lng)));
}

export function mapPoint(lat?: number | null, lng?: number | null) {
  return typeof lat === 'number' && typeof lng === 'number' && Math.abs(lat) <= 85 && Math.abs(lng) <= 180
    ? { lat, lng } : null;
}
