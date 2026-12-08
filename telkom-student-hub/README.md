# Telkom Hub

Aplikasi tebengan kampus dengan pencarian titik jemput sekitar, pemesanan berdasarkan pin GPS, dan posisi kendaraan yang diperbarui selama penjemputan. Supabase menyimpan akun, tebengan, pesanan, dan koordinasi antarpengguna.

## Jalankan secara lokal

Gunakan Node.js 22 atau lebih baru. Buat proyek Supabase dan ikuti [panduan deploy](../DEPLOYMENT.md) untuk memasang migrasi, menyiapkan akun, serta mengisi **.env.local** dari [.env.example](.env.example).

~~~sh
npm ci
npm run dev
~~~

Buka http://localhost:3000. Gunakan akun penumpang dan pengemudi terpisah untuk menguji pesanan yang sama. [Data contoh pilot](../supabase/seed_pilot.sql) menambahkan tiga penawaran bertanda contoh untuk akun pengemudi yang terdaftar.

## Rilis dan studi kasus

- [Panduan deploy Vercel dan Supabase](../DEPLOYMENT.md) mencakup konfigurasi, migrasi, verifikasi, dan pemulihan.
- [Studi kasus dan audit MLTI](../AUDIT_MLTI.md) memetakan keempat CLO ke rancangan, literatur primer, dan hasil pengujian.
- [Lisensi data peta kampus](public/campus-map.LICENSE.txt) menjelaskan asal dan cakupan data lokal.

~~~sh
npm run lint
npx tsc --noEmit
npm run build
npm audit --omit=dev
~~~
