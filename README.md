# SIA Andira · Empat siklus

Simulasi pendidikan sistem informasi akuntansi perkebunan sawit. Gunakan data fiktif saja. Proyek ini bukan situs resmi perusahaan.

**Isi repo** mencakup frontend React, backend API, skema dan data latihan lokal untuk 15 akun. Versi ini diambil dari aplikasi demo Cloudflare dan dijalankan dengan SQLite di komputer sendiri. Tidak diperlukan akun Cloudflare, XAMPP, pnpm atau file .env.

[Demo bersama](https://troverint.github.io/sia-andira/) · [44 studi kasus](https://troverint.github.io/sia-andira/studi-kasus/) · [Latihan gabungan J7](https://troverint.github.io/sia-andira/studi-kasus/j7/)

## 1. Jalankan di komputer sendiri

Pasang [Node.js 24 atau lebih baru beserta npm](https://nodejs.org/en/download). Tutup dan buka kembali VS Code, lalu pilih Terminal → New Terminal. Periksa dengan `node -v` (diuji dengan v24.13.1) dan `npm -v`.

Untuk mencoba **ZIP revisi UAS**, ekstrak dan buka folder yang berisi `package.json`, lalu jalankan `npm.cmd ci` dan `npm.cmd start` di PowerShell. Tautan demo bersama dan cabang utama GitHub bisa masih memakai rilis sebelumnya.

Untuk mengambil kode dari GitHub, pasang [Git](https://git-scm.com/downloads) dan jalankan satu per satu di terminal.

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

Periksa periode terbuka dan tanggal tindakan sebelum menyimpan. Data awal adalah simulasi Desember 2026. Sales bisa memilih tanggal bukti dalam periode terbuka. Sistem menyarankan hari ini WIB jika bulannya terbuka, atau akhir bulan terbuka terakhir yang sudah lewat. Jika hanya tersedia periode mendatang, sistem menyarankan hari pertama periode tersebut. Latihan J7 memiliki tanggal dan database latihan terpisah.

## 3. Database dan kerja kelompok

[Nama tabel Indonesia dan pemetaan ERD](docs/Tabel-Indonesia.md) · [Daftar nama lama dan baru](docs/Nama-tabel.csv)

Sebelum memperbarui salinan lokal, tutup server dan cadangkan folder `data`. Saat dijalankan kembali, server menerapkan migrasi 0005 sekali. Gunakan kode dan skema database dari rilis yang sama.

Saat daftar siklus pertama kali dimuat, aplikasi mengisi data contoh di `data/andira.sqlite`. Data bertahan setelah restart. Setiap hasil clone punya salinan sendiri. Git tidak menyinkronkan transaksi. Jika ingin melihat transaksi teman di komputer lain, gunakan tautan demo bersama di atas.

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

## 6. Mencoba revisi UAS

1. Pilih kartu dan tekan **Masuk**. Semua 15 akun demo tetap tanpa sandi. Pensil di menu berarti bisa mengisi atau memproses sesuai tahap. Mata berarti hanya dapat melihat. Legenda ada di bawah navigasi. Saat keluar, tekan **Batal** atau Esc untuk melanjutkan pekerjaan.
2. **QC → Timbang TBS**. Gunakan bruto 1.200 kg, tara 200 kg, mentah 20 kg dan potongan lain 30 kg. Hasil netto 1.000 kg, total potongan 50 kg (5%) dan diterima 950 kg (95%). Gudang menerima tiket internal sebelum Produksi dapat memilih lotnya.
3. **Produksi → Pengolahan batch**. Pilih Shift 1, 2, atau 3. Durasi awal 480 menit. Bila mesin berhenti 30 menit, tersisa 450 menit efektif. Kapasitas simulasi 30 ton per jam memberikan batas 225.000 kg. Hasil CPO dan PK tidak boleh melebihi TBS ditambah olah ulang. Rendemen CPO (OER) dan PK (KER) memakai TBS sebagai pembagi. Tanpa TBS, keduanya ditampilkan sebagai tanda pisah.
4. **Sales → Pesanan pelanggan → Catat versi kontrak**. Pilih pelanggan dan produk. Harga per kg berasal dari Admin. Pajak simulasi otomatis 11% untuk kontrak baru dan revisi. Tarif pada versi lama tetap tersimpan. Buat versi baru untuk perubahan harga atau ketentuan. Contoh 1.000 kg × Rp16.000 dengan pajak 11% menghasilkan Rp17.760.000. Uang muka 30% berjumlah Rp5.328.000. Simulasi nilai belum mencatat penjualan. Jika tanggal terkunci, minta Akuntansi memeriksa **Periode** untuk unit yang benar.
5. **HRD → Finance → Manajemen → Finance**. HRD menghitung, Finance memverifikasi, Manajemen menyetujui, lalu Finance melakukan posting. Penyusun tidak bisa mengesahkan sendiri. Orang yang sudah memverifikasi tidak bisa menyetujui meski berganti peran. Kembalikan payroll lama tanpa identitas verifikator untuk diperiksa lagi sebelum posting. Koreksi tetap merujuk slip asal.
6. **Akuntansi** dapat memeriksa periode unit PKS dan KEBUN. Di buku besar gunakan **Tautan** untuk menelusuri transaksi. Pada HP atau tablet pilih **Lihat** untuk membuka rincian dan gunakan Esc atau tombol tutup.

### Menautkan penerima gaji ke akun lokal

Akun demo mewakili peran. Nama tiga karyawan contoh belum dipasangkan dengan akun. Pemeriksaan gaji sendiri menggunakan hubungan satu akun ke satu karyawan di `karyawan.user_id`. Setelah akun ditautkan, penerima tidak dapat memproses gajinya sendiri, termasuk koreksi, pengaturan rekening, persetujuan bukti pembayaran, transfer, dan rekonsiliasi. Tanpa hubungan ini aplikasi belum bisa mengenali bahwa pengguna adalah penerima slip.

Pemilik salinan lokal dapat menghentikan server, mencadangkan folder `data`, dan meninjau pasangan terlebih dahulu. Contoh berikut hanya menampilkan pratinjau. Ganti nomor karyawan dan akun dengan pasangan yang benar.

~~~sh
node link-employee.mjs PKS DEMO-PKS-01 mandor
~~~

Jika identitas cocok, tambahkan `--apply` di akhir perintah. Perintah ini bekerja pada database lokal sesuai `DATA_DIR`, menolak akun dari unit lain dan tidak mengganti pasangan yang sudah ada. Tidak ada tombol untuk mengatur hubungan ini lewat akun demo. Sediakan petugas pengganti jika penerima juga bertugas menghitung, memverifikasi, menyetujui atau memposting gaji. Petugas tersebut tidak bisa memproses daftar gaji yang memuat slipnya sendiri.

## 7. Demo lewat tunnel HTTPS, jika diperlukan

Gunakan hanya data fiktif. Siapa pun yang memiliki URL dapat memilih peran demo dan mengubah data sesuai izinnya. Untuk latihan bersama gunakan folder data terpisah, misalnya `data/demo-kelas`. Server tetap mendengarkan `127.0.0.1`. Perintah berikut tidak membuat tunnel otomatis.

~~~powershell
$env:DATA_DIR = 'data/demo-kelas'
$env:ALLOW_TUNNEL = '1'
npm.cmd start
~~~

Arahkan tunnel ke `http://127.0.0.1:5198` dan buka `https://nama-tunnel/workspace`. Proxy perlu meneruskan Host aslinya dan `X-Forwarded-Proto: https`. Hanya subdomain langsung dari `trycloudflare.com` dan `ngrok-free.app` yang diterima. Jika nama sudah diketahui, tetapkan `$env:TUNNEL_HOST = 'nama-tunnel.trycloudflare.com'` sebelum menyalakan ulang server untuk membatasi akses ke satu host. Ganti dengan nama sebenarnya, tanpa protokol atau path. Bila selesai, hentikan tunnel dan server dengan Ctrl+C. Kembali ke terminal PowerShell baru untuk mode lokal bawaan.

## 8. Build dan pengujian

~~~sh
npm run build
npm run build:pages
npm test
~~~

Build Pages mencetak direktori statis lokal. Untuk domain sendiri, atur `ANDIRA_PAGES_ORIGIN` dan `ANDIRA_API_ORIGIN` ke origin HTTPS tanpa path lalu `ANDIRA_PAGES_PATH` ke path seperti `/sia-andira/`. Gunakan pengaturan sama saat membangun Worker dan Pages. Perintah di atas tidak menerbitkan perubahan atau memigrasikan D1 online. Terapkan migrasi berurutan sampai `drizzle/0005_nama_tabel_indonesia.sql` pada database tujuan sebelum menjalankan Worker baru. Untuk SQLite lokal, migrasi dilakukan saat server mulai.

Logo daun resmi tersimpan di `apps/web/src/assets/logo-andira-daun.png` (240 × 140) dan ikon tab di `apps/web/src/assets/favicon-andira-daun.png` (48 × 48). Setelah mengganti aset, jalankan kembali build agar alamat gambar ikut diperbarui.
