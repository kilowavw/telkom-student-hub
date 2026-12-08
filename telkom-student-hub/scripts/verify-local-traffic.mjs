import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { createClient } from '@supabase/supabase-js';

const origin = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '');
assert.ok(['http:', 'https:'].includes(origin.protocol) &&
  ['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname) &&
  !origin.username && !origin.password && origin.pathname === '/' && !origin.search && !origin.hash,
'Gunakan URL Supabase lokal.');
const serviceKey = process.env.PILOT_LOCAL_SERVICE_KEY;
const publicKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
assert.ok(serviceKey && publicKey, 'Isi PILOT_LOCAL_SERVICE_KEY dan NEXT_PUBLIC_SUPABASE_ANON_KEY.');

const pairs = Number(process.argv[2] ?? 24);
assert.ok(Number.isInteger(pairs) && pairs >= 1 && pairs <= 48, 'Masukkan 1–48 pasangan uji.');
const run = randomBytes(6).toString('hex');
const config = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const admin = createClient(origin.origin, serviceKey, config);
const users = [];
const observers = [];
const latitude = -6.9741;
const longitude = 107.6319;
const pairsInTest = [];

async function checked(operation) {
  const { data, error } = await operation;
  if (error) throw new Error(error.code ? `${error.code}: ${error.message}` : error.message);
  return data;
}

async function createActor(label) {
  const email = `traffic-${run}-${label}@example.invalid`;
  const password = randomBytes(20).toString('base64url') + 'A0!';
  const { user } = await checked(admin.auth.admin.createUser({ email, password, email_confirm: true }));
  users.push(user.id);
  const client = createClient(origin.origin, publicKey, config);
  await checked(client.auth.signInWithPassword({ email, password }));
  return { client, id: user.id };
}

// Wait for completed operations before deleting their fixtures, including after a partial failure.
async function all(operations) {
  const results = await Promise.allSettled(operations);
  const failure = results.find((result) => result.status === 'rejected');
  if (failure) throw failure.reason;
  return results.map((result) => result.value);
}

async function setupPair(index, category) {
  const [driver, rider] = await all([createActor(`d${index}`), createActor(`r${index}`)]);
  const { id: vehicle } = await checked(admin.from('vehicles').insert({
    owner_id: driver.id, type: 'Motor', brand: 'Honda', model: 'Vario', color: 'Hitam', license_plate: '', capacity: 1,
  }).select('id').single());
  const { id: ride } = await checked(admin.from('service_listings').insert({
    provider_id: driver.id, vehicle_id: vehicle, category_id: category, title: `Uji beban ${run}`,
    origin: 'Gerbang 3 Telkom University', destination: 'Transmart Buahbatu',
    origin_lat: latitude, origin_lng: longitude, destination_lat: -6.9672, destination_lng: 107.6377,
    capacity: 1, available_capacity: 1, price: 4000, scheduled_at: new Date(Date.now() + 3600000).toISOString(),
    passenger_preference: 'female',
  }).select('id').single());
  return { driver, rider, ride };
}

function timed(samples, operation) {
  const started = performance.now();
  return operation().then((value) => {
    samples.push(performance.now() - started);
    return value;
  });
}

function report(label, values) {
  assert.ok(values.length > 0);
  const sorted = values.toSorted((a, b) => a - b);
  const p95 = sorted[Math.ceil(sorted.length * 0.95) - 1];
  console.log(`${label} | n=${sorted.length} | p95=${Math.round(p95)} ms | maks=${Math.round(sorted.at(-1))} ms`);
}

const searching = [];
const booking = [];
const writing = [];
const receiving = [];

try {
  const { id: category } = await checked(admin.from('service_categories').select('id').eq('slug', 'ride').single());
  for (let start = 0; start < pairs; start += 4) {
    const batch = Array.from({ length: Math.min(4, pairs - start) }, (_, index) => setupPair(start + index, category));
    pairsInTest.push(...await all(batch));
  }

  const search = (pair) => timed(searching, () => checked(pair.rider.client.rpc('nearby_rides', {
    latitude, longitude, radius_m: 1000,
  })));
  await all(pairsInTest.map(async (pair) => {
    assert.ok((await search(pair)).some((row) => row.id === pair.ride), 'Tumpangan uji hilang dari pencarian.');
    pair.booking = await timed(booking, () => checked(pair.rider.client.rpc('book_ride_with_pickup', {
      ride_id: pair.ride, seats: 1, booking_note: '', gender_choice: 'female',
      meet_label: 'Gerbang 3', meet_lat: latitude, meet_lng: longitude,
    })));
    await checked(pair.driver.client.rpc('set_ride_order_status', { booking_id: pair.booking, next_status: 'accepted' }));
  }));

  await all(pairsInTest.map((pair) => new Promise((resolve, reject) => {
    const channel = pair.rider.client.channel('traffic-' + pair.booking);
    observers.push(pair.rider.client);
    const timeout = setTimeout(() => reject(new Error('Langganan Realtime melebihi 12 detik.')), 12000);
    const listen = (event) => channel.on('postgres_changes', {
      event, schema: 'public', table: 'booking_locations', filter: `booking_id=eq.${pair.booking}`,
    }, ({ new: row }) => {
      if (!pair.pending || row.user_id !== pair.driver.id || row.lat !== pair.pending.lat) return;
      receiving.push(performance.now() - pair.pending.started);
      pair.pending.resolve();
      pair.pending = null;
    });
    listen('INSERT');
    listen('UPDATE');
    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') { clearTimeout(timeout); resolve(); }
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        clearTimeout(timeout);
        reject(new Error('Langganan Realtime gagal: ' + status));
      }
    });
  })));

  for (let round = 0; round < 3; round++) {
    await all(pairsInTest.map(async (pair) => {
      const lat = -6.9729 + round * 0.0001;
      let timeout;
      const event = new Promise((resolve, reject) => {
        pair.pending = { lat, started: performance.now(), resolve };
        timeout = setTimeout(() => reject(new Error('Pembaruan GPS tidak diterima dalam 12 detik.')), 12000);
      });
      try {
        await all([event, search(pair), timed(writing, () => checked(pair.driver.client.rpc('share_booking_location', {
          target_booking: pair.booking, latitude: lat, longitude,
        })))]);
      } finally {
        clearTimeout(timeout);
        pair.pending = null;
      }
    }));
    if (round < 2) await sleep(5000);
  }

  assert.equal(receiving.length, pairs * 3);
  report('Pencarian radius', searching);
  report('Pemesanan', booking);
  report('Tulis GPS', writing);
  report('Kirim GPS sampai diterima penumpang', receiving);
} finally {
  await Promise.allSettled(observers.map((client) => client.removeAllChannels()));
  // Driver and passenger deletes can cascade into the same booking and positions.
  for (const id of users) {
    const { error } = await admin.auth.admin.deleteUser(id);
    if (error) {
      process.exitCode = 1;
      console.error(`Akun uji gagal dibersihkan: ${id} (${error.code ?? 'Auth'})`);
    }
  }
}
