# Cara menemukan data sesuai ERD Andira

Untuk nama tabel lama dan baru, buka [daftar tabel](Nama-tabel.csv). Untuk mencari dari diagram, buka [pemetaan 77 entitas ERD](Pemetaan-ERD-77.csv). Setiap baris memuat tabel yang terkait. Sebagian entitas memakai satu tabel yang sama, sebagian memerlukan beberapa tabel. Kode pada kolom `kind` tetap mengikuti data yang sudah tercatat.

| Yang dicari | Tabel | Cara membedakan |
|---|---|---|
| Karyawan dan gaji | `karyawan`, `penempatan_karyawan`, `tarif_jabatan` | Cocokkan nomor karyawan dan penempatan yang berlaku |
| Lowongan, lamaran, kontrak, BPJS, cuti | `dokumen_sdm` | `kind` berisi `vacancy`, `candidate`, `contract`, `bpjs` atau `leave` |
| Gaji per periode dan slip | `penggajian`, `rincian_penggajian` | Cocokkan `run_id` dan `employee_id` |
| Permintaan pembelian, permintaan penawaran, penawaran pemasok, pesanan pembelian | `dokumen_pengadaan` | `PR`, `RFQ`, `QUOTE`, `PO` |
| Penerimaan dan faktur pemasok | `dokumen_pengadaan` | `BPB` dan `INV` |
| Timbang dan proses | `penimbangan_tbs`, `batch_produksi`, `rincian_bahan_produksi`, `hasil_produksi` | Gunakan tiket, lot, lalu nomor batch |
| Pemeriksaan mutu | `tindakan_produksi` | Periksa hasil dan keputusan pelepasan lot |
| Penjualan | `pelanggan`, `kontrak_penjualan`, `pesanan_penjualan`, `surat_jalan`, `bukti_serah_terima`, `faktur_penjualan` | Telusuri dokumen terkait lewat `dokumen_penjualan` |
| Dana dan pelunasan | `mutasi_bank`, `dana_pelanggan`, `alokasi_pembayaran` | Pisahkan uang masuk dari alokasi ke faktur |
| Utang dan piutang | `utang_piutang` | `AP` untuk utang dan `AR` untuk piutang |
| Persediaan dan jurnal | `persediaan`, `mutasi_persediaan`, `jurnal`, `jurnal_baris` | Telusuri transaksi asal pada `pencatatan_transaksi` |

Contoh melihat penawaran pemasok di salinan database

```sql
SELECT * FROM dokumen_pengadaan WHERE kind = 'QUOTE' LIMIT 20;
```

Tabel dengan awalan `sementara_` dipakai saat validasi transaksi. Jangan menjumlahkan isinya dengan data utama. Tabel internal SQLite dan pencatat migrasi tetap dikelola oleh perangkat lunak masing-masing. Migrasi 0005 mengganti nama tabel fisik tanpa mengubah nama kolom, nilai, URL API, maupun hak akses. Perbarui kueri SQL manual yang masih memakai nama lama.
