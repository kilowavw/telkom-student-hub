import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium, devices, webkit } from 'playwright';

const sample = 'ceb7ff40-ee12-4ebf-9421-b787153319c5';
const pickup = { latitude: -6.9741, longitude: 107.6319, accuracy: 9 };

function credentials(role) {
  const email = process.env['PILOT_' + role + '_EMAIL'];
  const password = process.env['PILOT_' + role + '_PASSWORD'];
  assert.ok(email && password, 'Isi email dan kata sandi akun pilot ' + role + '.');
  return { email, password };
}

export async function verifyBookingFlow({ app, bypass, runModeration = false }) {
  const browserName = process.env.PILOT_BROWSER || 'chromium';
  assert.ok(['chromium', 'webkit'].includes(browserName), 'PILOT_BROWSER harus chromium atau webkit.');
  const browserType = browserName === 'webkit' ? webkit : chromium;
  const viewport = browserName === 'webkit' ? devices['iPhone 15'] : { viewport: { width: 430, height: 930 } };
  const rider = credentials('RIDER');
  const driver = credentials('DRIVER');
  const admin = runModeration ? credentials('ADMIN') : null;
  const accounts = [rider, driver, admin].filter(Boolean);
  assert.equal(new Set(accounts.map((account) => account.email.toLowerCase())).size, accounts.length, 'Gunakan akun pilot terpisah untuk setiap peran.');
  const browser = await browserType.launch({
    executablePath: browserName === 'chromium' ? process.env.PILOT_CHROME_EXECUTABLE || undefined : undefined,
    headless: true,
  });
  const secretValues = [...accounts.map((account) => account.password), bypass].filter(Boolean);
  let passengerPage;
  let bookingPath;
  let failure;

  async function newPage(geolocation) {
    const context = await browser.newContext({
      ...viewport, ...(geolocation ? { permissions: ['geolocation'], geolocation } : {}),
    });
    if (bypass) {
      const response = await context.request.get(app + '/login', {
        maxRedirects: 0,
        headers: {
          'x-vercel-protection-bypass': bypass,
          'x-vercel-set-bypass-cookie': 'true',
        },
      });
      assert.ok(response.status() < 400, 'Vercel menolak akses ke halaman login preview.');
    }
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    return page;
  }

  async function submitLogin(page, person) {
    await page.getByLabel('Alamat email').fill(person.email);
    await page.getByLabel('Kata sandi', { exact: true }).fill(person.password);
    await page.getByRole('button', { name: 'Masuk', exact: true }).click();
  }

  async function login(person, geolocation, onPage = () => {}) {
    const page = await newPage(geolocation);
    onPage(page);
    await page.goto(app + '/login');
    await submitLogin(page, person);
    await page.waitForURL(app + '/');
    return page;
  }

  async function roadGeometry(page, kind) {
    const path = page.locator('path.ride-map-' + kind + '-route');
    await path.waitFor();
    const geometry = await path.getAttribute('d');
    assert.ok((geometry?.match(/[ML]/g)?.length ?? 0) > 2, 'Garis rute tidak memperlihatkan belokan jalan.');
    return geometry;
  }

  async function cancelBooking(page, path) {
    await page.goto(app + '/activity');
    const own = page.locator('article').filter({ has: page.locator('a[href=' + JSON.stringify(path) + ']') });
    await own.getByRole('button', { name: 'Batalkan pesanan' }).click();
    await own.getByText('Dibatalkan', { exact: true }).waitFor();
  }

  async function verifyManualPickup() {
    const page = await newPage();
    let manualPath;
    try {
      await page.goto(app + '/search?near=1&origin=Tempat%20uji%20yang%20tidak%20terdaftar');
      await page.getByText(/Izin lokasi ditolak/).waitFor();
      await page.getByRole('button', { name: 'Pilih pin pencarian' }).click();
      const editor = page.getByRole('dialog', { name: 'Tentukan titik pencarian' });
      await editor.getByRole('button', { name: 'Perbesar peta' }).waitFor();
      await editor.getByText('Ketuk peta untuk memilih titik jemput', { exact: true }).waitFor();
      await editor.locator('.ride-map-canvas').click({ position: { x: 115, y: 125 } });
      const label = 'Gerbang samping uji pilot';
      await editor.getByLabel('Nama tempat atau patokan').fill(label);
      await editor.getByRole('button', { name: 'Cari dari pin ini' }).click();
      const responseForRadius = page.waitForResponse((response) => response.url().includes('/rpc/nearby_rides') &&
        response.request().postDataJSON()?.radius_m === 1000);
      await page.getByLabel('Radius', { exact: true }).selectOption('1');
      const nearbyResponse = await responseForRadius;
      assert.ok(nearbyResponse.ok(), 'Pencarian radius dari pin manual gagal.');
      const nearby = await nearbyResponse.json();
      assert.ok(nearby.some((ride) => ride.id === sample), 'Tumpangan kampus tidak muncul dalam radius 1 km dari pin.');
      assert.ok(!nearby.some((ride) => ride.id === 'cfed493b-c489-480e-9693-8dea2471cb21'), 'Radius 1 km memuat tumpangan contoh yang lebih jauh.');
      const sampleCard = page.locator('article').filter({ has: page.locator('a[href="/rides/' + sample + '"]') });
      await sampleCard.getByRole('button', { name: 'Pilih tumpangan' }).click();

      const confirm = page.getByRole('dialog', { name: 'Konfirmasi jemputan' });
      const denied = confirm.getByText('Izin lokasi ditolak. Kamu masih bisa memilih titik di peta.', { exact: true });
      await confirm.getByText(label, { exact: true }).waitFor();
      const note = 'Tunggu di dekat gerbang samping';
      await confirm.getByLabel(/^Gender pemesan/).selectOption('female');
      await confirm.getByLabel('Catatan ke pengemudi (opsional)').fill(note);
      await confirm.getByRole('button', { name: 'Masuk untuk memesan' }).click();
      await page.waitForURL('**/login?next=*');
      const returnPath = new URL(page.url()).searchParams.get('next') ?? '';
      assert.ok(returnPath.startsWith('/rides/' + sample + '?book=1&resume=') && /^[a-f0-9]{32}$/.test(returnPath.split('resume=')[1]),
        'Tautan login harus memakai referensi draf untuk tumpangan yang dipilih.');
      await page.reload();
      await submitLogin(page, rider);
      await page.waitForURL('**/rides/' + sample + '?book=1*');
      await confirm.getByRole('button', { name: 'Kirim permintaan' }).waitFor();
      assert.equal(await confirm.getByText(label, { exact: true }).count(), 1, 'Pin pilihan tamu hilang setelah masuk.');
      assert.equal(await confirm.getByLabel(/^Gender pemesan/).inputValue(), 'female', 'Pilihan gender hilang setelah masuk.');
      assert.equal(await confirm.getByLabel('Catatan ke pengemudi (opsional)').inputValue(), note, 'Catatan jemput hilang setelah masuk.');
      await page.waitForFunction(() => sessionStorage.getItem('telkom-hub.booking-draft') === null);
      await confirm.getByRole('button', { name: 'Pakai lokasi saya' }).click();
      await denied.waitFor();
      assert.equal(await confirm.getByText(label, { exact: true }).count(), 1, 'Pin manual hilang setelah browser menolak GPS kembali.');
      await confirm.getByLabel(/^Gender pemesan/).selectOption('female');
      const submitted = page.waitForResponse((response) => response.url().endsWith('/rpc/book_ride_with_pickup'));
      await confirm.getByRole('button', { name: 'Kirim permintaan' }).click();
      const response = await submitted;
      await page.waitForURL('**/bookings/**');
      manualPath = new URL(page.url()).pathname;
      const saved = response.request().postDataJSON();
      const directions = await page.getByRole('link', { name: 'Arah ke titik jemput' }).getAttribute('href');
      assert.equal(saved.meet_label, label, 'Pemesanan mengirim nama pin yang berbeda.');
      assert.equal(saved.booking_note, note, 'Pemesanan mengirim catatan jemput yang berbeda.');
      const fromSearch = nearbyResponse.request().postDataJSON();
      assert.equal(saved.meet_lat, fromSearch.latitude, 'Lokasi pesanan berubah setelah pencarian.');
      assert.equal(saved.meet_lng, fromSearch.longitude, 'Lokasi pesanan berubah setelah pencarian.');
      const [latitude, longitude] = new URL(directions).searchParams.get('destination').split(',').map(Number);
      assert.ok(Math.abs(latitude - saved.meet_lat) < 1e-9 && Math.abs(longitude - saved.meet_lng) < 1e-9,
        'Koordinat pin manual tidak tersimpan pada pesanan.');
      await page.getByText(label, { exact: true }).waitFor();
    } finally {
      try { if (manualPath) await cancelBooking(page, manualPath); }
      finally { await page.context().close(); }
    }
  }

  async function verifyImpreciseGps() {
    const page = await login(rider, { ...pickup, accuracy: 380 });
    try {
      await page.goto(app + '/search?near=1');
      await page.getByText('Akurasi GPS ±380 m. Pilih pin agar pusat pencarian lebih tepat.', { exact: false }).waitFor();
      await page.getByRole('button', { name: 'Pilih pin pencarian' }).waitFor();
      assert.equal(await page.getByRole('heading', { name: 'Tumpangan terdekat' }).count(), 0, 'GPS kurang akurat langsung dipakai sebagai pusat radius.');
    } finally { await page.context().close(); }
  }

  async function verifyModeration(driverPage, bookingId) {
    const help = passengerPage.getByRole('region', { name: 'Bantuan perjalanan' });
    const note = 'Uji pilot laporan pesanan ' + bookingId;
    await help.getByRole('button', { name: 'Laporkan masalah' }).click();
    const form = passengerPage.getByRole('dialog', { name: 'Laporkan Masalah' });
    await form.getByRole('radio', { name: 'Lainnya' }).check();
    await form.getByLabel('Rincian tambahan (opsional)').fill(note);
    await form.getByRole('button', { name: 'Kirim Laporan' }).click();
    await help.getByRole('status').getByText('Baru', { exact: true }).waitFor();

    const driverHelp = driverPage.getByRole('region', { name: 'Bantuan perjalanan' });
    await driverHelp.getByRole('button', { name: 'Laporkan masalah' }).waitFor();
    assert.equal(await driverHelp.getByRole('status').count(), 0, 'Pengemudi dapat melihat status laporan penumpang.');

    const moderator = await login(admin, pickup);
    await moderator.goto(app + '/admin');
    const incident = moderator.getByRole('region', { name: 'Antrean laporan' }).locator('article').filter({ hasText: note });
    await incident.getByText(bookingId, { exact: true }).waitFor();
    await incident.getByRole('button', { name: 'Tandai ditinjau' }).click();
    await incident.getByText('Ditinjau', { exact: true }).waitFor();
    await incident.getByRole('button', { name: 'Selesaikan laporan' }).click();
    await incident.waitFor({ state: 'detached' });
    await moderator.getByLabel('Filter laporan').selectOption('all');
    await incident.getByText('Selesai', { exact: true }).waitFor();
    await help.getByRole('button', { name: 'Perbarui status laporan' }).click();
    await help.getByRole('status').getByText('Selesai', { exact: true }).waitFor();
  }

  try {
    await verifyManualPickup();
    await verifyImpreciseGps();
    let inboxReady = false;
    const driverPage = await login(driver, { latitude: -6.97288, longitude: 107.6334, accuracy: 10 }, (page) => {
      page.on('websocket', (ws) => ws.on('framereceived', ({ payload }) => {
        const frame = String(payload);
        if (frame.includes('phx_reply') && frame.includes('postgres_changes') && frame.includes('provider_id=eq.')) {
          inboxReady = true;
        }
      }));
    });
    await driverPage.waitForURL(app + '/');
    passengerPage = await login(rider, pickup);
    const events = [];
    let muteInitialPosition = false;
    let droppedPosition = false;
    let positionSnapshots = 0;
    passengerPage.on('response', (response) => {
      if (response.ok() && response.url().endsWith('/rpc/read_booking_locations')) positionSnapshots += 1;
    });
    await passengerPage.routeWebSocket(/\/realtime\/v1\/websocket(?:\?|$)/, (socket) => {
      const server = socket.connectToServer();
      server.onMessage((message) => {
        const frame = String(message);
        if (frame.includes('commit_timestamp') && bookingPath && frame.includes(bookingPath.split('/').at(-1))) {
          const location = frame.includes('"table":"booking_locations"');
          const order = frame.includes('"table":"service_orders"');
          if (muteInitialPosition && (location || order)) {
            if (location) droppedPosition = true;
            return;
          }
          if (location) events.push(frame);
        }
        socket.send(message);
      });
    });
    await passengerPage.goto(app + '/search?near=1');
    await passengerPage.getByRole('heading', { name: 'Tumpangan terdekat' }).waitFor();
    const offer = passengerPage.locator('article').filter({ has: passengerPage.locator('a[href="/rides/' + sample + '"]') });
    await offer.getByRole('button', { name: 'Pilih tumpangan' }).click();
    await passengerPage.getByText('Lokasi saya', { exact: true }).waitFor();
    await passengerPage.getByLabel(/^Gender pemesan/).selectOption('male');
    await passengerPage.getByRole('button', { name: 'Kirim permintaan' }).click();
    await passengerPage.getByText('Pilihan gender belum sesuai preferensi pengemudi.', { exact: true }).waitFor();
    for (let attempt = 0; attempt < 30 && !inboxReady; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    assert.ok(inboxReady, 'Langganan permintaan pengemudi belum siap.');
    await passengerPage.getByLabel(/^Gender pemesan/).selectOption('female');
    await passengerPage.getByRole('button', { name: 'Kirim permintaan' }).click();
    await passengerPage.waitForURL('**/bookings/**');
    bookingPath = new URL(passengerPage.url()).pathname;
    const directions = (page) => page.getByRole('link', { name: 'Arah ke titik jemput' }).getAttribute('href');
    const target = await directions(passengerPage);
    assert.ok(decodeURIComponent(target).includes(pickup.latitude + ',' + pickup.longitude),
      'Pesanan tidak memakai pin GPS yang dikonfirmasi.');

    const notification = driverPage.locator('[data-sonner-toast]').filter({ hasText: 'Permintaan tumpangan baru' });
    await notification.getByRole('button', { name: 'Buka titik jemput' }).click();
    await driverPage.waitForURL(app + bookingPath);
    assert.equal(await directions(driverPage), target, 'Pengemudi melihat pin berbeda.');
    await driverPage.getByRole('link', { name: /Permintaan tumpangan \(\d+ menunggu\)/ }).click();
    await driverPage.waitForURL(app + '/activity?tab=driver');
    await driverPage.getByRole('region', { name: 'Tebengan saya' }).locator('a[href=' + JSON.stringify(bookingPath) + ']').click();
    await driverPage.getByRole('button', { name: 'Terima pesanan' }).click();
    await passengerPage.getByText('Jemputan dikonfirmasi', { exact: true }).waitFor();
    for (let attempt = 0; attempt < 20 && positionSnapshots === 0; attempt++) await sleep(100);
    assert.ok(positionSnapshots > 0, 'Sinkronisasi awal penumpang belum selesai.');
    muteInitialPosition = true;
    await driverPage.getByRole('button', { name: 'Mulai menuju jemput' }).click();
    const marker = passengerPage.locator('.vehicle-marker-motor');
    await marker.waitFor({ timeout: 7000 });
    assert.ok(droppedPosition, 'Simulasi tidak menangkap event GPS pertama dari server.');
    await passengerPage.getByText('Pengemudi menuju lokasi jemput', { exact: true }).waitFor({ timeout: 5000 });
    muteInitialPosition = false;
    const firstRoad = await roadGeometry(passengerPage, 'pickup');
    await roadGeometry(driverPage, 'pickup');
    const initial = await marker.locator('..').getAttribute('style');
    await driverPage.context().setGeolocation({ latitude: -6.97240, longitude: 107.63410, accuracy: 8 });
    await passengerPage.waitForFunction((previous) => {
      const marker = document.querySelector('.vehicle-marker-frame');
      return marker && marker.getAttribute('style') !== previous;
    }, initial);
    assert.ok(events.some((frame) => frame.includes(bookingPath.split('/').at(-1))),
      'Tidak ada event Supabase Realtime untuk pesanan ini.');
    await passengerPage.waitForFunction((previous) => {
      const current = document.querySelector('path.ride-map-pickup-route')?.getAttribute('d');
      return Boolean(current && current !== previous);
    }, firstRoad);

    const offlinePosition = { latitude: -6.97212, longitude: 107.63442, accuracy: 8 };
    const driverContext = driverPage.context();
    const moved = await marker.locator('..').getAttribute('style');
    const locationRequests = [];
    const isRecoveryWrite = (request) => request.url().endsWith('/rpc/share_booking_location') &&
      request.postDataJSON()?.latitude === offlinePosition.latitude;
    driverPage.on('response', (response) => {
      if (isRecoveryWrite(response.request())) locationRequests.push(response.status());
    });
    driverPage.on('requestfailed', (request) => {
      if (isRecoveryWrite(request)) locationRequests.push(request.failure()?.errorText);
    });
    await driverContext.setOffline(true);
    try {
      await driverPage.getByText('Koneksi terputus. Posisi akan dikirim setelah tersambung kembali.', { exact: true }).waitFor({ timeout: 4000 });
      await driverContext.setGeolocation(offlinePosition);
      await sleep(5500);
      assert.ok(!events.some((frame) => frame.includes(String(offlinePosition.latitude))), 'Posisi baru terkirim sebelum koneksi pulih.');
    } finally {
      await driverContext.setOffline(false);
    }
    const bookingId = bookingPath.split('/').at(-1);
    const recovered = () => events.some((frame) => frame.includes(bookingId) &&
      frame.includes(String(offlinePosition.latitude)) && frame.includes(String(offlinePosition.longitude)));
    const deadline = Date.now() + 10000;
    while (!recovered() && Date.now() < deadline) await sleep(100);
    if (!recovered()) {
      const trackingStatus = await driverPage.getByRole('region', { name: 'Status jemputan' }).getByRole('status').allTextContents();
      throw new Error(`Posisi belum diterima dalam 10 detik. Pengemudi: ${trackingStatus.join(' ')}. Permintaan GPS: ${locationRequests.join(', ') || 'kosong'}.`);
    }
    await passengerPage.waitForFunction((previous) => {
      const marker = document.querySelector('.vehicle-marker-frame');
      return marker && marker.getAttribute('style') !== previous;
    }, moved);

    await passengerPage.getByRole('button', { name: 'Ke tujuan', exact: true }).click();
    await roadGeometry(passengerPage, 'trip');
    await passengerPage.locator('.ride-map-marker.marker-start').waitFor();
    const destinationPin = await passengerPage.locator('.ride-map-marker.marker-finish').boundingBox();
    const controls = await passengerPage.locator('.map-controls').boundingBox();
    assert.ok(destinationPin && controls, 'Penanda tujuan atau kontrol peta tidak terlihat.');
    const overlapsControls = destinationPin.x < controls.x + controls.width && destinationPin.x + destinationPin.width > controls.x &&
      destinationPin.y < controls.y + controls.height && destinationPin.y + destinationPin.height > controls.y;
    assert.ok(!overlapsControls, 'Penanda tujuan tertutup tombol peta.');
    await passengerPage.locator('.ride-map-pickup-route').waitFor({ state: 'detached' });
    await passengerPage.getByRole('button', { name: 'Jemputan', exact: true }).click();
    await roadGeometry(passengerPage, 'pickup');

    await driverContext.setOffline(true);
    try {
      const offlineStop = driverPage.waitForEvent('requestfailed', { timeout: 6000, predicate: (request) =>
        request.url().endsWith('/rpc/share_booking_location') && request.postDataJSON()?.latitude === null });
      await driverPage.getByRole('button', { name: 'Berhenti berbagi' }).click();
      await offlineStop;
      await driverPage.waitForFunction((id) => (sessionStorage.getItem('telkom-hub.location-stops') ?? '').includes(id), bookingId);
    } finally {
      await driverContext.setOffline(false);
    }
    await marker.waitFor({ state: 'detached', timeout: 8000 });
    await driverPage.waitForFunction((id) => !(sessionStorage.getItem('telkom-hub.location-stops') ?? '').includes(id), bookingId);
    await passengerPage.locator('.ride-map-pickup-route').waitFor({ state: 'detached' });
    if (admin) await verifyModeration(driverPage, bookingId);
  } catch (error) {
    failure = error;
  } finally {
    if (bookingPath) {
      try {
        await cancelBooking(passengerPage, bookingPath);
      } catch {
        const message = 'Pembatalan otomatis gagal untuk pesanan uji ' + bookingPath + '.';
        failure = new Error(failure ? String(failure.message).split('\n')[0] + ' · ' + message : message);
      }
    }
    await browser.close();
  }

  if (failure) {
    let message = String(failure.message).split('\n')[0];
    for (const value of secretValues) message = message.replaceAll(value, '[rahasia]');
    throw new Error(message);
  }
}
