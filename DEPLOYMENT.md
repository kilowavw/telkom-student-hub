# Deploy Telkom Hub

Gunakan Node.js 22 atau lebih baru dan Supabase untuk data dan autentikasi. Aplikasi Next.js bisa dijalankan di Vercel atau Cloudflare Workers. Semua jam keberangkatan ditampilkan dalam WIB.

## 1. Siapkan Supabase

1. Buat proyek Supabase. Pada SQL Editor, jalankan [01_schema.sql](supabase/migrations/01_schema.sql) untuk database baru, lalu [02_production_workflows.sql](supabase/migrations/02_production_workflows.sql), [03_pickup_coordination.sql](supabase/migrations/03_pickup_coordination.sql), [04_nearby_and_live_pickup.sql](supabase/migrations/04_nearby_and_live_pickup.sql), [05_driver_inbox.sql](supabase/migrations/05_driver_inbox.sql), [06_booking_reports.sql](supabase/migrations/06_booking_reports.sql), [07_reciprocal_ride_ratings.sql](supabase/migrations/07_reciprocal_ride_ratings.sql), [08_location_sharing_sessions.sql](supabase/migrations/08_location_sharing_sessions.sql), [09_ride_requests.sql](supabase/migrations/09_ride_requests.sql), dan [seed.sql](supabase/seed.sql). Jika skema awal sudah terpasang, jalankan migrasi yang belum dipasang dan periksa akun yang sudah memiliki is_admin. Migrasi 05 mengisi pengemudi pada pesanan yang sudah ada. Seed dasar mengisi kategori layanan. Untuk tiga contoh perjalanan, jalankan [seed_pilot.sql](supabase/seed_pilot.sql) pada proyek pilot dengan UUID akun pengemudi yang sudah terdaftar. Ketiganya dijadwalkan pada hari berikutnya dalam WIB dan bertanda **Contoh pilot**.
2. Di **Authentication → URL Configuration**, isi **Site URL** dengan domain HTTPS tujuan. Tambahkan URL callback yang dipakai, misalnya **https://domain-kamu/auth/callback** dan **http://localhost:3000/auth/callback**. Tambahkan URL preview yang sesuai bila menguji di Vercel preview.
3. Aktifkan provider email dan konfirmasi alamat email. Untuk pendaftaran publik dan tautan masuk, konfigurasi SMTP khusus. Template default dengan tautan konfirmasi Supabase mendukung callback PKCE. Buka tautan yang dikirim di browser yang memulai proses login.
4. Daftarkan akun pertama yang akan menjadi admin. Setelah pengguna terdaftar, salin UUID dari **Authentication → Users**. Melalui SQL Editor dengan hak pengelola, jalankan perintah di bawah. Ulangi login admin untuk memuat perannya.

~~~sql
update public.profiles
set is_admin = true, account_role = 'admin'
where id = 'UUID-AKUN-ADMIN';
~~~

Untuk pilot, tetapkan `account_role` menjadi `driver` atau `passenger` pada UUID masing-masing dengan hak pengelola. Peran bawaan `member` mendukung kedua alur perjalanan. Penumpang membuat rute dan memilih tawaran. Pengendara menggunakan kendaraan miliknya untuk mengajukan tarif. Tawaran yang dipilih menjadi satu pesanan bersama dengan titik jemput yang ditentukan penumpang.

Lencana kampus berasal dari alamat terkonfirmasi pada domain **student.telkomuniversity.ac.id** atau **telkomuniversity.ac.id**. Lencana menunjukkan kontrol atas alamat email kampus. [SMTP Supabase](https://supabase.com/docs/guides/auth/auth-smtp) · [Pengaturan keamanan Supabase](https://supabase.com/docs/guides/security/production-checklist)

## 2. Siapkan aplikasi

Salin [contoh konfigurasi](telkom-student-hub/.env.example) menjadi **telkom-student-hub/.env.local** untuk pengujian. Gunakan URL proyek dan publishable key (atau anon key lama) dari Supabase. Nama variabel di aplikasi adalah **NEXT_PUBLIC_SUPABASE_URL** dan **NEXT_PUBLIC_SUPABASE_ANON_KEY**.

- Akun dan data selalu menggunakan Supabase. Vercel Preview dan Production mewajibkan kedua variabel Supabase saat build. Untuk percobaan di perangkat berbeda, hubungkan kedua perangkat ke proyek backend yang sama.
- **NEXT_PUBLIC_CARTO_KEY** opsional. Peta kampus memakai aset lokal. Area lain memakai tile standar OpenStreetMap atau CARTO jika key diisi. Periksa cakupan penggunaan dan kebijakan layanan penyedia sebelum peluncuran publik. [Kebijakan tile OSM](https://operations.osmfoundation.org/policies/tiles/) · [CARTO Basemaps](https://carto.com/basemaps/)
- Rute di sekitar kampus hingga sebagian Buahbatu mengikuti graf jalan lokal. Perkirakan durasi tanpa data lalu lintas langsung. Untuk memperluas cakupan rute publik di Bandung, isi **OSRM_URL** dengan URL server OSRM yang diizinkan untuk trafik aplikasi. **OSRM_PROFILE** opsional dan default-nya **driving**. **OSRM_BEARER_TOKEN** dapat diisi jika server memerlukan autentikasi Bearer. Ketiganya adalah variabel server. Di luar cakupan rute yang tersedia, pin tetap tampil dan pengguna dapat membuka petunjuk arah eksternal.
- Pin jemput yang diubah penumpang tersimpan pada pesanan dan bisa dilihat kedua pihak. Pratinjau pin khusus memakai rute lokal. Posisi langsung dikirim hanya jika pengguna memilih berbagi pada pesanan yang diterima dan halaman terlihat. GPS mengirim pembaruan saat posisi berubah dengan batas satu pembaruan setiap empat detik di database. Ada pembaruan berkala saat kendaraan diam, dan posisi kadaluarsa setelah 90 detik. Penghentian berbagi membersihkan koordinat pengguna dan penutupan pesanan menghapus koordinat kedua pihak. Peta luar kampus meminta tile untuk area yang sedang terlihat. [Supabase Realtime](https://supabase.com/docs/guides/realtime/postgres-changes) [OSRM HTTP API](https://github.com/Project-OSRM/osrm-backend/blob/master/docs/http.md) · [Google Maps URLs](https://developers.google.com/maps/documentation/urls/get-started)

## 3. Deploy dan verifikasi

1. Dari folder **telkom-student-hub**, jalankan **npm ci**, **npm run lint**, **npx tsc --noEmit**, **npm run build**, dan **npm audit --omit=dev**.
2. Impor repositori di Vercel. Gunakan preset **Next.js** dan **Root Directory** **telkom-student-hub** bila repositori memuat folder proyek ini secara utuh. Masukkan variabel publik yang diperlukan di **Settings → Environment Variables**, lalu deploy preview. [Konfigurasi build Vercel](https://vercel.com/docs/builds/configure-a-build)
3. Jalankan pemeriksaan pilot di bawah pada URL preview. Lanjutkan uji preview dengan tiga akun yang berbeda. Tamu dapat mencari tanpa login. Penumpang mencari dalam radius 1, 3, 5, atau 10 km dengan GPS atau **Pilih pin pencarian**. Uji bahwa pin pilihan tetap terisi ketika penumpang membuka pemesanan dari hasil pencarian. Uji penawaran dengan preferensi gender tertentu, kemudian buat pesanan dengan pin GPS yang sudah diperiksa. Pengemudi bisa membuka pin yang sama sebelum menerima. Setelah diterima, dari perangkat pengemudi pilih **Mulai menuju jemput**. Pastikan avatar kendaraannya bergerak pada perangkat penumpang, lalu uji status tiba, mulai perjalanan, selesai, dan penghentian pelacakan. Pengemudi hanya dapat menerima sampai kuota habis. Batalkan satu pesanan sebelum berangkat dan periksa kursi kembali tersedia. Selesaikan perjalanan, beri ulasan, lalu ajukan laporan dan periksa statusnya setelah admin memuat ulang halaman.
4. Uji satu login email dari perangkat yang akan dipakai, peta luar kampus, izin GPS dan penolakan izin. Setelah lulus, promosikan deploy ke domain produksi dan ulangi cek singkat. [Promosi deployment Vercel](https://vercel.com/docs/deployments/promoting-a-deployment)

Setelah menyelesaikan satu perjalanan uji, buka **Beri ulasan** dari kedua akun. Periksa bahwa masing-masing akun dapat mengirim satu ulasan. Profil penumpang mencatat skor sebagai penumpang. Kartu tebengan memakai skor pengemudi dari ulasan yang diterimanya saat mengemudi.

### Pemeriksaan pilot

Jalankan dari folder **telkom-student-hub** dengan variabel publik Supabase yang sama seperti deployment.

~~~sh
npm run verify:pilot -- https://url-preview
npm run verify:pilot -- https://url-preview --samples
~~~

Pemeriksaan membaca aplikasi, rute lokal, avatar, dan pengaturan Auth. Pemeriksaan juga memastikan RPC pencarian tersedia dan akses anonim ke pesanan serta posisi langsung ditolak. Pakai **--samples** setelah seed tiga tumpangan contoh diterapkan. Untuk Vercel Preview yang terlindungi, sediakan **PILOT_PREVIEW_BYPASS** melalui penyimpanan rahasia.

Untuk mengulang uji jemputan dari dua akun, gunakan akun penumpang dan pemilik seed pengemudi pada database pilot. Atur **PILOT_RIDER_EMAIL**, **PILOT_RIDER_PASSWORD**, **PILOT_DRIVER_EMAIL**, dan **PILOT_DRIVER_PASSWORD** sebagai variabel proses. Uji ini memastikan pin manual membatasi hasil pencarian, bertahan setelah tamu masuk, dan menyimpan koordinat yang sama pada pesanan. Draf tamu berlaku 15 menit di tab asal dan dipulihkan saat konfirmasi dibuka. Skrip membuat dua pesanan uji dan membatalkan keduanya. Jalankan secara serial pada proyek pilot agar kursi contoh tersedia.

~~~sh
npx playwright install chromium
npm run verify:pilot -- https://url-preview --booking
~~~

**PILOT_CHROME_EXECUTABLE** opsional jika Chromium sudah tersedia secara lokal. Untuk mengulang alur yang sama dengan emulasi iPhone 15, jalankan `npx playwright install webkit` dan atur **PILOT_BROWSER=webkit** sebelum verifikasi. Setiap alur browser menguji izin GPS ditolak, pemesanan dengan pin manual, dan pelacakan dengan koordinat fixture. Untuk keputusan rilis, ulangi izin GPS, login email, dan pelacakan di perangkat yang akan digunakan. [Mesin browser Playwright](https://playwright.dev/docs/browsers#webkit)

Tambahkan **PILOT_ADMIN_EMAIL** dan **PILOT_ADMIN_PASSWORD** untuk menguji moderasi dari akun ketiga. Jalankan `npm run verify:pilot -- https://url-preview --moderation` pada proyek pilot. Pengujian ini juga mencakup alur booking dan menyimpan satu laporan bertanda uji dengan status selesai.

Uji dua akun juga mengecek notifikasi permintaan pengemudi dari beranda, tautan langsung ke titik jemput, dan jumlah permintaan pada ikon lonceng. Lonceng menampilkan permintaan yang masih menunggu ketika pengemudi kembali membuka aplikasi. Pada awal jemputan, penumpang memeriksa data posisi lebih sering sampai kendaraan terlihat atau jendela sinkronisasi 18 detik berakhir. Skrip menahan pesan WebSocket pertama dan menunggu avatar muncul melalui pembacaan Supabase. Skrip kemudian memutus jaringan pengemudi, mengubah posisi GPS, dan memeriksa pemulihan setelah koneksi kembali.

Skrip juga menekan **Berhenti berbagi** saat pengemudi offline. Tab menyimpan permintaan berhenti sementara dan mengirim ulang setelah tersambung. Server menerapkan permintaan itu pada sesi berbagi asalnya. Sesi baru tetap dapat menyiarkan posisi. Jika perangkat terus offline, server berhenti menyajikan koordinat ketika umur posisi terakhir melewati 90 detik.

Peta jemput memakai graf jalan kampus di browser untuk menggambar rute biru dari posisi pengemudi ke pin jemput. Graf dimuat saat kendaraan mulai berbagi lokasi. Di luar cakupan graf, peta tetap menampilkan posisi, pin, dan tombol petunjuk arah. Tab **Ke tujuan** menampilkan rute perjalanan A–B. Uji browser mengecek bahwa kedua garis mengikuti belokan jalan dan garis jemput berubah saat kendaraan bergerak.

### Uji beban lokal

Jalankan dari **telkom-student-hub** dengan Supabase lokal yang sudah dimigrasikan dan berisi kategori layanan. Masukkan **NEXT_PUBLIC_SUPABASE_URL** dan **NEXT_PUBLIC_SUPABASE_ANON_KEY** untuk instance lokal. Sediakan service key lokal melalui variabel proses **PILOT_LOCAL_SERVICE_KEY**. Skrip membuat akun dan perjalanan sementara, menguji pencarian, booking, dan tiga gelombang posisi langsung bersamaan, lalu menghapus akun ujinya.

~~~sh
node scripts/verify-local-traffic.mjs 48
~~~

Gunakan hasil ini sebagai tolok ukur lokal. Untuk mengukur kapasitas rilis, ulangi pola lalu lintas di lingkungan uji hosted dengan kuota dan konfigurasi yang mewakili produksi, lalu ukur juga jaringan perangkat, GPS, dan pemuatan peta.

## 4. Operasi dan pemulihan

- Cek status pemasok bila login, peta, atau hosting terganggu. Pantau antrean laporan melalui menu **Moderasi**.
- Uji **Bantuan perjalanan** dari halaman pesanan. Laporan pengemudi atau penumpang memuat ID pesanan untuk moderator. Pelapor bisa memperbarui status setelah moderator menyelesaikan laporan. Hak baca isi laporan dibatasi pada pelapor dan moderator.
- Jika rilis aplikasi mengganggu layanan, arahkan domain ke build sebelumnya yang kompatibel dengan database. Vercel Instant Rollback mengembalikan deployment, termasuk konfigurasi yang melekat pada deployment itu. Perubahan database ditangani terpisah melalui perbaikan migrasi; buat cadangan sesuai fasilitas proyek sebelum perubahan skema. [Instant Rollback Vercel](https://vercel.com/docs/instant-rollback)
- Akun Supabase yang sudah ada tetap berjalan setelah migrasi. Pengguna prototipe lama yang hanya punya akun browser perlu mendaftar di Supabase dan menerbitkan ulang perjalanan yang masih berlaku.

## Preview dengan Cloudflare Workers

Konfigurasi Workers memakai OpenNext dan Node.js compatibility. Jalankan perintah dari folder **telkom-student-hub**. Isi **NEXT_PUBLIC_SUPABASE_URL** dan **NEXT_PUBLIC_SUPABASE_ANON_KEY** ketika build, lalu sediakan nilai yang sama pada runtime Worker agar callback login bisa membuka sesi. Untuk preview lokal, simpan kedua nilai tersebut di **.env.local** untuk build dan **.dev.vars** untuk runtime. Tambahkan URL callback preview ke daftar redirect Supabase.

~~~sh
npm ci
npm run cf:build
npm run cf:preview
npm run verify:pilot -- http://127.0.0.1:8787 --moderation
~~~

Untuk memeriksa bundel tanpa mengunggahnya, gunakan `npx wrangler deploy --dry-run`. Untuk preview HTTPS, hubungkan akun Cloudflare melalui `npx wrangler login`, pakai URL backend hosted saat build dan runtime, lalu jalankan `npx opennextjs-cloudflare deploy`. Periksa variabel runtime Worker dan ulangi pemeriksaan pilot pada URL yang diterbitkan. [Panduan OpenNext untuk Cloudflare](https://developers.cloudflare.com/workers/framework-guides/web-apps/opennext/)
