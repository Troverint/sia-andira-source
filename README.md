# SIA Andira · Empat siklus

Simulasi pendidikan sistem informasi akuntansi perkebunan sawit. Gunakan data fiktif saja. Proyek ini bukan situs resmi perusahaan.

**Isi repo** mencakup frontend React, backend API, skema dan data latihan lokal untuk 15 akun. Versi ini diambil dari aplikasi demo Cloudflare dan dijalankan dengan SQLite di komputer sendiri. Tidak diperlukan akun Cloudflare, XAMPP, pnpm atau file .env.

[Demo bersama](https://troverint.github.io/sia-andira/) · [44 studi kasus](https://troverint.github.io/sia-andira/studi-kasus/) · [Latihan gabungan J7](https://troverint.github.io/sia-andira/studi-kasus/j7/)

## 1. Jalankan di komputer sendiri

Pasang [Node.js 24.x beserta npm](https://nodejs.org/en/download) dan [Git](https://git-scm.com/downloads). Tutup dan buka kembali VS Code, lalu pilih Terminal → New Terminal. Periksa dengan `node -v` (harus v24.x), `npm -v` dan `git --version`.

Jalankan satu per satu di terminal.

~~~sh
git clone https://github.com/Troverint/sia-andira-source.git
cd sia-andira-source
npm ci
npm start
~~~

Bila memakai **Code → Download ZIP**, ekstrak dahulu. Buka folder yang berisi package.json di VS Code lalu jalankan dua perintah terakhir.

Buka **[http://127.0.0.1:5198/workspace](http://127.0.0.1:5198/workspace)** di Chrome atau Edge. Biarkan terminal tetap terbuka. Pilih kartu akun dan klik **Masuk** tanpa mengetik password. Keluar lalu pilih kartu lain untuk melanjutkan tugas antarperan di database yang sama.

- Untuk berhenti, tekan Ctrl+C. Untuk menjalankan kembali, buka terminal di folder proyek dan jalankan `npm start`.
- Setelah mengedit kode, hentikan server dan jalankan `npm start` kembali agar tampilan serta API dibangun ulang.
- Di PowerShell yang memblokir npm.ps1, gunakan `npm.cmd ci` dan `npm.cmd start`.

## 2. Pilih akun sesuai pekerjaan

| Siklus | Peran dan tugas |
| --- | --- |
| Pengeluaran | Pengadaan membuat pesanan beli, Gudang menerima barang, Finance memeriksa tagihan, Treasury mencocokkan pembayaran. |
| Produksi | Produksi mengolah bahan per batch, QC memeriksa mutu dan merilis lot, Gudang menangani persediaan. |
| Pendapatan | Sales membuat kontrak, penawaran dan pesanan. Manajemen menyetujui, Gudang menyiapkan pengiriman, Treasury memeriksa dana dan Finance mencocokkan alokasi. |
| MSDM dan penggajian | HRD merekrut dan menghitung gaji, HRGA mencatat kontrak dan BPJS, Mandor mencatat kerja lapangan, HSE menangani K3. Finance memverifikasi dan melakukan posting setelah persetujuan Manajemen. |
| Lintas siklus | Admin mengelola data induk, Akuntansi meninjau jurnal dan periode, Auditor memeriksa laporan. |

Coba **Admin → Master data → Jabatan dan gaji**, lalu keluar dan masuk sebagai **HRD → Kebutuhan tenaga kerja**. Pilih Operator dan isi jumlah 1. Pada data awal, golongan G2 dan gaji Rp5 juta terisi otomatis. Lanjutkan dengan [negosiasi gaji](https://troverint.github.io/sia-andira/studi-kasus/#k43) atau [peringatan kekurangan stok](https://troverint.github.io/sia-andira/studi-kasus/#k44).

Periksa periode terbuka dan tanggal tindakan sebelum menyimpan. Data awal adalah simulasi Desember 2026. Tanggal penjualan mengikuti hari ini WIB. Latihan J7 memiliki tanggal dan database latihan terpisah.

## 3. Database dan kerja kelompok

Saat pertama masuk, aplikasi mengisi data contoh di `data/andira.sqlite`. Data bertahan setelah restart. Setiap hasil clone punya salinan sendiri. Git tidak menyinkronkan transaksi. Jika ingin melihat transaksi teman di komputer lain, gunakan tautan demo bersama di atas.

- Untuk melihat tabel, hentikan server lalu buka salinan file dengan [DB Browser for SQLite](https://sqlitebrowser.org/). Hindari mengubah tabel manual karena stok, jurnal dan persetujuan saling terkait.
- Untuk mencadangkan, hentikan server lalu salin seluruh folder data. Untuk mengulang latihan, ubah nama folder data menjadi data-cadangan di luar repo, jalankan kembali dan login. Simpan cadangan bila ingin memulihkan latihan sebelumnya.
- Repo tidak berisi database aktif D1, kunci pemilik, halaman owner atau akses deployment. Jangan unggah database, token atau data sungguhan. Server lokal hanya untuk latihan di komputer sendiri.

## 4. Pengembangan dan tes

| Lokasi | Isi |
| --- | --- |
| apps/web/src | Tampilan dan formulir |
| apps/api/src | API, izin, validasi dan proses transaksi |
| shared | Definisi alur, akun dan perhitungan bersama |
| drizzle | Migrasi SQL lokal |
| worker | Router, adaptor database, metadata dan data fiktif |
| preview.mjs dan mock-d1.mjs | Server lokal dan penyimpanan SQLite |

Jalankan `npm test` untuk membangun proyek dan menguji alur transaksi, hak akses, pengulangan posting serta penyimpanan setelah restart. Tes memakai database terpisah. Untuk mengambil pembaruan, simpan perubahan kode sendiri, hentikan server, lalu jalankan `git pull --ff-only`, `npm ci`, dan `npm start`.

## 5. Jika gagal

- **Port sudah dipakai** — di PowerShell jalankan `$env:PORT='5200'` lalu `npm.cmd start`. Di CMD jalankan `set PORT=5200` lalu `npm start`. Buka http://127.0.0.1:5200/workspace.
- **403 saat membuka web lokal** — gunakan alamat 127.0.0.1 persis seperti yang dicetak terminal. Jangan membuka langsung file HTML atau memakai Live Server.
- **node:sqlite tidak tersedia** — periksa versi Node. Peringatan ExperimentalWarning tentang SQLite pada Node 24 bisa muncul meski server sudah berjalan.
- **Menu atau dropdown kosong** — cocokkan akun, unit, status persetujuan, stok bebas dan periode. Buka petunjuk di bawah kolom terkait.
- **Port tes sibuk** — ganti TEST_PORT dari nilai awal 25198 sebelum menjalankan tes.
