# Studi kasus MLTI Telkom Hub

Telkom Hub mempertemukan penumpang dan pengemudi untuk tebengan kampus. Studi kasus ini mengevaluasi kontrol pada aplikasi dan pemasok teknologinya. Data uji berasal dari browser dan stack Supabase lokal pada 7 Desember 2026. Uji verifikasi mencakup login email, transaksi PostgREST, pembaruan posisi melalui Realtime antarakun, dan pengujian SQL pada PostgreSQL asli. Angka operasional perlu diisi setelah aplikasi mendapat pengguna dan data produksi.

## CLO-04.1 · Perencanaan sumber daya dan rantai pasok

Aliran layanan dimulai saat pengemudi mempublikasikan rute dan kapasitas. Penumpang menemukan rute, mengirim permintaan, lalu menerima keputusan. Aplikasi mendelegasikan hosting ke Vercel, identitas dan penyimpanan ke Supabase, serta peta di luar kampus ke pemasok tile. Jika login via tautan, email juga bergantung pada SMTP. Pengemudi menyediakan kursi secara langsung. Gangguan dapat berawal pada salah satu pemasok lalu memengaruhi peran lain, misalnya email yang terlambat menyebabkan penumpang gagal masuk sebelum jadwal berangkat.

| Penyedia jasa | Sumber daya dan masalah | Pengendalian pada studi kasus | Pemilik tindakan |
|---|---|---|---|
| Pengemudi komunitas | Kursi, titik temu, dan waktu. Permintaan serentak bisa melebihi kuota. Titik temu yang keliru memicu keterlambatan. | Kuota berubah atomik saat penerimaan. Pembatalan sebelum berangkat mengembalikan kursi. Pengemudi bisa memilih titik temu di peta. | Pengemudi dan pengelola aplikasi |
| Supabase dan pemasok SMTP | Identitas, database, dan pengiriman email. Gangguan, kuota, atau salah konfigurasi dapat menghentikan login. | Daftar publik tidak meminta autentikasi saat database tersedia. Hak akses dibatasi pada database. Panduan rilis menguji konfirmasi email dan SMTP. | Pengelola data dan autentikasi |
| OpenStreetMap atau CARTO, dan OSRM opsional | Tile dan geometri. Batas penggunaan, perubahan kebijakan, atau gangguan jaringan mengurangi cakupan peta. | Area kampus punya aset peta dan jaringan rute jalan lokal dengan atribusi. Jika rute jalan tidak ditemukan, pin tetap tampil dan tautan petunjuk arah tersedia. | Pengelola integrasi peta |
| Vercel | Build, deployment, dan domain. Versi aplikasi atau variabel lingkungan yang keliru dapat membuat layanan gagal dibuka. | Build bersih, preview, verifikasi sebelum promosi, serta prosedur rollback. | Pengelola rilis |

Perencanaan menggunakan inventaris pemasok dan data, peta dependensi layanan, serta prioritas risiko. Tinjau risiko tiap pemasok dengan skala kemungkinan dan dampak 1–3, lalu gunakan hasil perkaliannya untuk mengurutkan tindakan. Sebelum rilis, kegagalan auth dan inkonsistensi kuota menjadi prioritas karena menghentikan transaksi. Peta eksternal bisa ditangani setelah itu selama peta lokal dan titik temu tetap bisa digunakan. Skor dan ambang kuota pemasok harus diperbarui dari status layanan dan insiden yang teramati. [NIST SP 1305 untuk risiko rantai pasok](https://csrc.nist.gov/pubs/sp/1305/final) · [Kebijakan tile OSM](https://operations.osmfoundation.org/policies/tiles/) · [Panduan SMTP Supabase](https://supabase.com/docs/guides/auth/auth-smtp)

Data publik meliputi rute, jadwal, kapasitas, dan informasi pengemudi yang diperlukan untuk pencarian. Nomor HP hanya dibaca lewat profil sendiri. Gender pemesan bersifat opsional dan mengikuti hak baca pesanan untuk penumpang dan pengemudi. Gender pengemudi yang diisi secara sukarela dapat muncul di daftar dan dipakai sebagai filter. Preferensi gender penumpang dapat ditetapkan untuk tiap tebengan. Database memeriksa kesesuaian pilihan yang dinyatakan pemesan. Catatan insiden dibaca pelapor dan admin. Lokasi perangkat baru menjadi bagian dari data publik jika dipilih untuk titik temu pada tebengan yang dipublikasikan. [Model otorisasi RLS Supabase](https://supabase.com/docs/guides/database/postgres/row-level-security)

## CLO-04.2 · Evaluasi kerangka MLTI

| Kerangka atau standar | Fokus dan cara kerja | Penggunaan di Telkom Hub | Keterbatasan evaluasi |
|---|---|---|---|
| ITIL 4 | Service Value System menghubungkan prinsip panduan, tata kelola, rantai nilai, praktik, dan perbaikan berkelanjutan. Dimensinya menilai orang, teknologi, pemasok, dan proses. | Menjadi acuan operasi booking, penanganan insiden, pengelolaan pemasok, dan rilis. | Pengukuran perlu riwayat insiden dan data pengguna setelah rilis. |
| COBIT 2019 | Memetakan tujuan tata kelola dan manajemen informasi serta teknologi ke hasil dan pertanggungjawaban organisasi. | Gunakan APO10 untuk akuntabilitas pemasok dan MEA01 untuk pemantauan kinerja serta kesesuaian rilis. | Studi kasus kecil cukup menerapkan objektif yang relevan dan memerlukan penanggung jawab yang jelas. |
| ISO/IEC 20000-1:2018 | Menentukan persyaratan sistem manajemen layanan dari perencanaan hingga evaluasi serta perbaikan. | Jadikan acuan pembuktian yang dapat diaudit melalui cakupan layanan, bukti pengujian, dan pencatatan keputusan. | Penilaian formal memerlukan cakupan, kebijakan, bukti historis, dan audit organisasi. |

Rujukan primer untuk tabel. [PeopleCert tentang praktik ITIL 4](https://www.peoplecert.org/news-and-announcements/2023/itil-4-management-practices-2023) · [ISACA COBIT 2019 Governance and Management Objectives](https://www.isaca.org/store2/product/CB19FGMP-C) · [ISO/IEC 20000-1:2018](https://www.iso.org/standard/70636.html)

## CLO-09.1 · Rumusan masalah dan hubungan dengan ITIL 4

**Rumusan masalah.** Bagaimana layanan bisa menjaga akurasi kursi dan titik temu, menjaga data pengguna, serta memulihkan layanan saat autentikasi, peta, atau rilis bermasalah?

| Aktivitas rantai nilai ITIL 4 | Penerapan di Telkom Hub |
|---|---|
| Plan | Tetapkan cakupan layanan, pemilik data, hak akses, dan dependensi pemasok. |
| Engage | Penumpang mengajukan permintaan dan melaporkan masalah. Pengemudi merespons dan admin menangani laporan. |
| Design & Transition | Rancang alur persetujuan, batas data pribadi, serta verifikasi preview dan prosedur pemulihan. |
| Obtain/Build | Implementasikan peta ringan, akses berbasis RLS, dan transaksi booking yang mengunci baris perjalanan. |
| Deliver & Support | Jalankan pemesanan, pembatalan, penyelesaian, ulasan, dan moderasi. |
| Improve | Gunakan jumlah penolakan kuota, insiden terbuka, dan hasil smoke test untuk menentukan prioritas perbaikan. |

Keempat dimensi muncul pada pembagian peran, arsitektur dan data terkelola, kontrak/ketergantungan pemasok, serta aliran permintaan hingga evaluasi. [PeopleCert tentang praktik dan rantai nilai ITIL 4](https://www.peoplecert.org/news-and-announcements/2023/itil-4-management-practices-2023)

## CLO-09.2 · Audit tiga sublayanan

Kriteria kerja menggunakan tiga kategori praktik ITIL 4. **Lulus lokal** berarti skenario dapat direproduksi di lingkungan pengujian. **Parsial** berarti kontrol berfungsi lokal dan masih ada bukti yang perlu dikumpulkan di lingkungan target. [PeopleCert ITIL FAQ](https://www.peoplecert.org/help-and-support/faq-itil)

| Kategori dan praktik | Sublayanan yang diaudit | Kriteria dan bukti sampel | Hasil dan tindakan |
|---|---|---|---|
| General management · Supplier Management | Kontinuitas peta saat tile eksternal gagal | Satu skenario browser seluler memblokir tile standar OSM. Peta kampus tetap menampilkan vektor lokal dan penanda rute. Pemasok, cakupan, konfigurasi dan lisensi didokumentasikan. | **Parsial.** Cakupan lokal lulus. Tetapkan pemilik, kriteria penyedia, dan pengujian berkala peta di luar kampus. |
| Service management · Incident Management | Pelaporan dan peninjauan masalah perjalanan | Uji browser dari tiga akun membuktikan penumpang dapat melapor dari halaman pesanan, moderator dapat meninjau sampai selesai, dan pelapor dapat melihat status akhir. Uji database mencakup laporan dari pengemudi, percobaan ulang yang mengembalikan ID yang sama, pembatasan akses isi laporan, dan pencatatan moderator. | **Lulus lokal.** Gunakan jumlah laporan terbuka dan umur laporan tertua untuk menentukan prioritas moderator. |
| Technical management · Deployment Management | Paket rilis aplikasi dan migrasi booking | Salinan proyek lulus `npm ci`, lint, dan build produksi. Instalasi sebelumnya membuktikan migrasi 01–06 dari database kosong dan seed pilot yang konsisten. Upgrade 07 lulus SQL dan uji browser ulasan dua peran. Dua pengiriman ulasan bersamaan menghasilkan satu ulasan. Simulasi pesan GPS awal yang terlewat memverifikasi bahwa pembacaan cadangan Supabase memunculkan avatar dan status jemput di browser penumpang. | **Parsial.** Lanjutkan pengujian terintegrasi pada preview dengan Supabase hosted, SMTP, dan perangkat yang akan digunakan. |

Untuk audit berikutnya, catat waktu dibuat, waktu perubahan status, dan status terakhir dari laporan. Gunakan data itu untuk menghitung jumlah dan umur laporan yang belum ditangani, kemudian prioritaskan laporan yang mengganggu keselamatan atau alur pemesanan. Catat setiap rilis dengan versi, lingkungan, hasil smoke test, dan keputusan promosi. Catat keberhasilan peta di dalam serta luar kampus secara terpisah agar fallback lokal tidak menutupi gangguan pemasok.

### Bukti beban lokal untuk Deployment Management

Supabase lokal melayani 48 pasangan pengemudi dan penumpang. Semua perjalanan diterima dan setiap penumpang menerima tiga pembaruan posisi saat permintaan pencarian juga berjalan. Uji terpisah mengirim dua penerimaan sekaligus pada perjalanan dengan satu kursi tersisa. Hanya satu penerimaan berhasil dan kuota akhir tetap nol.

| Operasi | Sampel | P95 | Maksimum |
|---|---:|---:|---:|
| Pencarian radius | 192 | 410 ms | 480 ms |
| Membuat pesanan | 48 | 130 ms | 335 ms |
| Menulis pembaruan GPS | 144 | 170 ms | 173 ms |
| Mengirim posisi sampai event diterima penumpang | 144 | 808 ms | 808 ms |

Durasi diukur oleh satu runner lokal melalui PostgREST dan WebSocket. Hasil memerlukan pengujian ulang dengan konfigurasi hosted, perangkat lapangan, dan beban selama jam sibuk sebelum kapasitas pengguna publik dapat ditentukan. [Skrip uji beban lokal](telkom-student-hub/scripts/verify-local-traffic.mjs)

Bukti teknis dan panduan pengulangan. [Migrasi transaksi dan akses](supabase/migrations/02_production_workflows.sql) · [Migrasi koordinasi jemput](supabase/migrations/03_pickup_coordination.sql) · [Cek migrasi dan alur database](supabase/tests/workflows.sql) · [Cek radius, preferensi, dan koordinasi posisi](supabase/tests/live_pickup.sql) · [Runbook deployment](DEPLOYMENT.md)
