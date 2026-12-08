import assert from 'node:assert/strict';

const [appArgument, ...options] = process.argv.slice(2);
const runModeration = options.includes('--moderation');
const runBooking = options.includes('--booking') || runModeration;
const requiredSamples = options.includes('--samples') || runBooking;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const bypass = process.env.PILOT_PREVIEW_BYPASS;
const campus = { lat: -6.9739614, lng: 107.6326403 };

function serviceOrigin(value) {
  let url;
  try { url = new URL(value); }
  catch { throw new Error('Isi URL aplikasi dan URL Supabase yang valid.'); }
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if ((!loopback || url.protocol !== 'http:') && url.protocol !== 'https:') {
    throw new Error('Gunakan HTTPS untuk pilot online. HTTP didukung di localhost.');
  }
  if (url.pathname !== '/' || url.search || url.hash || url.username || url.password) {
    throw new Error('Gunakan URL induk aplikasi dan Supabase.');
  }
  return url.origin;
}

async function check(label, test) {
  try { await test(); console.log('LULUS  ' + label); }
  catch (error) {
    process.exitCode = 1;
    console.error('GAGAL  ' + label + ' · ' + String(error.message).split('\n')[0]);
  }
}

function validResponse(response, status = 200) {
  assert.equal(response.status, status, 'HTTP ' + response.status + ' (target ' + status + ')');
}

async function verify() {
  if (!appArgument || options.some((option) => !['--samples', '--booking', '--moderation'].includes(option))) {
    throw new Error('Gunakan npm run verify:pilot -- <URL> [--samples] [--booking] [--moderation].');
  }
  assert.ok(key, 'NEXT_PUBLIC_SUPABASE_ANON_KEY belum diisi.');
  const app = serviceOrigin(appArgument);
  const backend = serviceOrigin(process.env.NEXT_PUBLIC_SUPABASE_URL);
  if (app.startsWith('https:')) assert.ok(backend.startsWith('https:'), 'Pilot HTTPS memerlukan URL Supabase HTTPS.');
  const appHeaders = bypass ? { 'x-vercel-protection-bypass': bypass } : {};
  const backendHeaders = { apikey: key, ...(key.startsWith('eyJ') ? { Authorization: 'Bearer ' + key } : {}) };
  const send = (origin, headers) => (path, init = {}) => fetch(origin + path, {
    ...init, redirect: 'error', signal: AbortSignal.timeout(12000), headers: { ...headers, ...init.headers },
  });
  const appGet = send(app, appHeaders);
  const db = send(backend, backendHeaders);

  await Promise.all([
    check('Halaman utama dan rute login', async () => {
      const [home, login] = await Promise.all([appGet('/'), appGet('/login')]);
      validResponse(home);
      validResponse(login);
      assert.match(await home.text(), /Telkom Hub/);
      assert.match(await login.text(), /Telkom Hub/);
    }),
    check('Rute kampus dari server deployment', async () => {
      const response = await appGet('/api/route-jalan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: campus, to: { lat: -6.9672094, lng: 107.6376602 }, localOnly: true }),
      });
      validResponse(response);
      const { route } = await response.json();
      assert.ok(route?.points.length > 3 && route.distance > 100, 'Geometri jalan lokal tidak tersedia.');
    }),
    check('Aset avatar kendaraan', async () => {
      for (const asset of ['/vehicle-motor.svg', '/vehicle-car.svg']) {
        const response = await appGet(asset);
        validResponse(response);
        assert.match(response.headers.get('content-type') ?? '', /image\/svg\+xml/);
        const svg = await response.text();
        assert.match(svg, /<svg[\s>]/);
        for (const comment of svg.matchAll(/<!--([\s\S]*?)-->/g)) {
          assert.ok(!comment[1].includes('--'), 'Avatar memuat komentar XML yang tidak valid.');
        }
      }
    }),
    check('Supabase Auth dan skema pencarian sekitar', async () => {
      const auth = await db('/auth/v1/settings');
      validResponse(auth);
      assert.equal((await auth.json()).external?.email, true, 'Provider email belum aktif.');
      const response = await db('/rest/v1/rpc/nearby_rides?select=id,passenger_preference,is_sample&limit=1', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ latitude: campus.lat, longitude: campus.lng, radius_m: 3000 }),
      });
      validResponse(response);
      assert.ok(Array.isArray(await response.json()), 'RPC nearby_rides belum siap.');
    }),
    check('Data pesanan dan GPS pribadi dibatasi untuk tamu', async () => {
      for (const [table, column] of [['service_orders', 'id'], ['booking_locations', 'booking_id']]) {
        const response = await db('/rest/v1/' + table + '?select=' + column + '&limit=1');
        assert.ok([401, 403].includes(response.status), 'Akses anonim ' + table + ' mengembalikan HTTP ' + response.status);
      }
    }),
  ]);

  if (requiredSamples) {
    await check('Tiga tumpangan contoh aktif', async () => {
      const response = await db('/rest/v1/service_listings?' + new URLSearchParams({
        select: 'id,available_capacity,passenger_preference', is_sample: 'eq.true', status: 'eq.active',
        scheduled_at: 'gt.' + new Date().toISOString(), limit: '3',
      }));
      validResponse(response);
      const rows = await response.json();
      assert.equal(rows.length, 3, 'Seed pilot belum diterapkan atau jadwal sudah lewat.');
      assert.ok(rows.some((ride) => ride.passenger_preference === 'female' && ride.available_capacity > 0),
        'Tumpangan contoh dengan preferensi perempuan perlu satu kursi tersedia.');
    });
  }

  if (!process.exitCode && runBooking) {
    const label = runModeration ? 'Pemesanan, pelacakan kendaraan, laporan, dan moderasi dari tiga akun'
      : 'Notifikasi, rute jemput dan tujuan, pemulihan GPS, serta pembatalan dari dua akun';
    await check(label, async () => {
      const { verifyBookingFlow } = await import('./verify-pilot-booking.mjs');
      await verifyBookingFlow({ app, bypass, runModeration });
    });
  }
  if (!runBooking) console.log('Gunakan --booking pada lingkungan pilot untuk uji dua akun.');
}

try { await verify(); }
catch (error) { console.error(String(error.message).split('\n')[0]); process.exitCode = 1; }
