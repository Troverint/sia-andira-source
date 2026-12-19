-- Hanya perubahan nama. Kolom, relasi, riwayat, dan nilai transaksi dipertahankan.
ALTER TABLE "accounting_periods" RENAME TO "periode_akuntansi";
--> statement-breakpoint
ALTER TABLE "attendance_cutoffs" RENAME TO "batas_presensi";
--> statement-breakpoint
ALTER TABLE "attendance_records" RENAME TO "presensi";
--> statement-breakpoint
ALTER TABLE "audit_entries" RENAME TO "log_audit";
--> statement-breakpoint
ALTER TABLE "bank_accounts" RENAME TO "kas_bank";
--> statement-breakpoint
ALTER TABLE "bank_transactions" RENAME TO "mutasi_bank";
--> statement-breakpoint
ALTER TABLE "demo_cycles" RENAME TO "siklus_demo";
--> statement-breakpoint
ALTER TABLE "demo_state" RENAME TO "status_demo";
--> statement-breakpoint
ALTER TABLE "disposition_cost_changes" RENAME TO "perubahan_biaya_disposisi";
--> statement-breakpoint
ALTER TABLE "documents" RENAME TO "dokumen";
--> statement-breakpoint
ALTER TABLE "document_series" RENAME TO "penomoran_dokumen";
--> statement-breakpoint
ALTER TABLE "employees" RENAME TO "karyawan";
--> statement-breakpoint
ALTER TABLE "employee_placements" RENAME TO "penempatan_karyawan";
--> statement-breakpoint
ALTER TABLE "hr_history" RENAME TO "riwayat_sdm";
--> statement-breakpoint
ALTER TABLE "hr_records" RENAME TO "dokumen_sdm";
--> statement-breakpoint
ALTER TABLE "idempotency_requests" RENAME TO "kendali_permintaan_ganda";
--> statement-breakpoint
ALTER TABLE "journal_entries" RENAME TO "jurnal";
--> statement-breakpoint
ALTER TABLE "journal_lines" RENAME TO "jurnal_baris";
--> statement-breakpoint
ALTER TABLE "leave_entitlements" RENAME TO "hak_cuti";
--> statement-breakpoint
ALTER TABLE "m3_commands" RENAME TO "tindakan_penggajian_dan_pembayaran";
--> statement-breakpoint
ALTER TABLE "master_records" RENAME TO "data_induk";
--> statement-breakpoint
ALTER TABLE "opening_stock_sources" RENAME TO "sumber_saldo_awal_persediaan";
--> statement-breakpoint
ALTER TABLE "open_items" RENAME TO "utang_piutang";
--> statement-breakpoint
ALTER TABLE "payment_attempts" RENAME TO "percobaan_pembayaran";
--> statement-breakpoint
ALTER TABLE "payment_destinations" RENAME TO "tujuan_pembayaran";
--> statement-breakpoint
ALTER TABLE "payment_lines" RENAME TO "rincian_voucher_pembayaran";
--> statement-breakpoint
ALTER TABLE "payment_settlements" RENAME TO "pembayaran";
--> statement-breakpoint
ALTER TABLE "payment_vouchers" RENAME TO "voucher_pembayaran";
--> statement-breakpoint
ALTER TABLE "payroll_allocations" RENAME TO "alokasi_biaya_tk";
--> statement-breakpoint
ALTER TABLE "payroll_batches" RENAME TO "batch_biaya_tenaga_kerja";
--> statement-breakpoint
ALTER TABLE "payroll_corrections" RENAME TO "koreksi_penggajian";
--> statement-breakpoint
ALTER TABLE "payroll_lines" RENAME TO "rincian_penggajian";
--> statement-breakpoint
ALTER TABLE "payroll_line_revisions" RENAME TO "revisi_rincian_penggajian";
--> statement-breakpoint
ALTER TABLE "payroll_rules" RENAME TO "aturan_penggajian";
--> statement-breakpoint
ALTER TABLE "payroll_runs" RENAME TO "penggajian";
--> statement-breakpoint
ALTER TABLE "posting_events" RENAME TO "pencatatan_transaksi";
--> statement-breakpoint
ALTER TABLE "ppe_items" RENAME TO "daftar_apd";
--> statement-breakpoint
ALTER TABLE "production_actions" RENAME TO "tindakan_produksi";
--> statement-breakpoint
ALTER TABLE "production_batches" RENAME TO "batch_produksi";
--> statement-breakpoint
ALTER TABLE "production_cost_versions" RENAME TO "biaya_produksi";
--> statement-breakpoint
ALTER TABLE "production_inputs" RENAME TO "rincian_bahan_produksi";
--> statement-breakpoint
ALTER TABLE "production_outputs" RENAME TO "hasil_produksi";
--> statement-breakpoint
ALTER TABLE "production_review_basis" RENAME TO "dasar_tinjauan_produksi";
--> statement-breakpoint
ALTER TABLE "production_weighing" RENAME TO "penimbangan_tbs";
--> statement-breakpoint
ALTER TABLE "product_cost_flows" RENAME TO "aliran_biaya_produk";
--> statement-breakpoint
ALTER TABLE "product_flow_adjustments" RENAME TO "penyesuaian_aliran_biaya_produk";
--> statement-breakpoint
ALTER TABLE "profile_preferences" RENAME TO "pengaturan_profil";
--> statement-breakpoint
ALTER TABLE "purchase_allocations" RENAME TO "alokasi_pembelian";
--> statement-breakpoint
ALTER TABLE "purchase_budgets" RENAME TO "anggaran_pembelian";
--> statement-breakpoint
ALTER TABLE "purchase_commands" RENAME TO "tindakan_pengadaan";
--> statement-breakpoint
ALTER TABLE "purchase_documents" RENAME TO "dokumen_pengadaan";
--> statement-breakpoint
ALTER TABLE "purchase_history" RENAME TO "riwayat_pengadaan";
--> statement-breakpoint
ALTER TABLE "purchase_inspections" RENAME TO "pemeriksaan_penerimaan";
--> statement-breakpoint
ALTER TABLE "purchase_lines" RENAME TO "rincian_pengadaan";
--> statement-breakpoint
ALTER TABLE "purchase_receipts" RENAME TO "bukti_penerimaan_barang";
--> statement-breakpoint
ALTER TABLE "purchase_returns" RENAME TO "retur_pembelian";
--> statement-breakpoint
ALTER TABLE "roles" RENAME TO "peran";
--> statement-breakpoint
ALTER TABLE "role_permissions" RENAME TO "hak_akses";
--> statement-breakpoint
ALTER TABLE "sales_allocations" RENAME TO "alokasi_pembayaran";
--> statement-breakpoint
ALTER TABLE "sales_ar_changes" RENAME TO "mutasi_piutang";
--> statement-breakpoint
ALTER TABLE "sales_contracts" RENAME TO "kontrak_penjualan";
--> statement-breakpoint
ALTER TABLE "sales_controls" RENAME TO "pengalihan_kendali";
--> statement-breakpoint
ALTER TABLE "sales_credit_notes" RENAME TO "nota_kredit";
--> statement-breakpoint
ALTER TABLE "sales_customers" RENAME TO "pelanggan";
--> statement-breakpoint
ALTER TABLE "sales_delivery_evidence" RENAME TO "bukti_serah_terima";
--> statement-breakpoint
ALTER TABLE "sales_documents" RENAME TO "dokumen_penjualan";
--> statement-breakpoint
ALTER TABLE "sales_fulfillment_history" RENAME TO "riwayat_pemenuhan_pesanan";
--> statement-breakpoint
ALTER TABLE "sales_funds" RENAME TO "dana_pelanggan";
--> statement-breakpoint
ALTER TABLE "sales_fund_changes" RENAME TO "mutasi_dana_pelanggan";
--> statement-breakpoint
ALTER TABLE "sales_invoices" RENAME TO "faktur_penjualan";
--> statement-breakpoint
ALTER TABLE "sales_invoice_lines" RENAME TO "rincian_faktur_penjualan";
--> statement-breakpoint
ALTER TABLE "sales_lines" RENAME TO "rincian_pesanan_penjualan";
--> statement-breakpoint
ALTER TABLE "sales_orders" RENAME TO "pesanan_penjualan";
--> statement-breakpoint
ALTER TABLE "sales_order_checks" RENAME TO "pemeriksaan_pesanan_penjualan";
--> statement-breakpoint
ALTER TABLE "sales_quotes" RENAME TO "penawaran_penjualan";
--> statement-breakpoint
ALTER TABLE "sales_refunds" RENAME TO "pengembalian_dana";
--> statement-breakpoint
ALTER TABLE "sales_release_lots" RENAME TO "lot_retur_lulus_mutu";
--> statement-breakpoint
ALTER TABLE "sales_reservations" RENAME TO "pencadangan_persediaan";
--> statement-breakpoint
ALTER TABLE "sales_returns" RENAME TO "retur_penjualan";
--> statement-breakpoint
ALTER TABLE "sales_shipments" RENAME TO "surat_jalan";
--> statement-breakpoint
ALTER TABLE "sales_transfers" RENAME TO "mutasi_pengiriman";
--> statement-breakpoint
ALTER TABLE "sessions" RENAME TO "sesi";
--> statement-breakpoint
ALTER TABLE "stock_balances" RENAME TO "persediaan";
--> statement-breakpoint
ALTER TABLE "stock_movements" RENAME TO "mutasi_persediaan";
--> statement-breakpoint
ALTER TABLE "supplier_credit_notes" RENAME TO "nota_kredit_pemasok";
--> statement-breakpoint
ALTER TABLE "supplier_invoice_keys" RENAME TO "referensi_faktur_pemasok";
--> statement-breakpoint
ALTER TABLE "tbs_receipt_claims" RENAME TO "kendali_penerimaan_tbs";
--> statement-breakpoint
ALTER TABLE "units" RENAME TO "unit_kerja";
--> statement-breakpoint
ALTER TABLE "users" RENAME TO "pengguna";
--> statement-breakpoint
ALTER TABLE "user_roles" RENAME TO "peran_pengguna";
--> statement-breakpoint
ALTER TABLE "vendor_credits" RENAME TO "kredit_pemasok";
--> statement-breakpoint
ALTER TABLE "item_rates" RENAME TO "harga_item";
--> statement-breakpoint
ALTER TABLE "job_rates" RENAME TO "tarif_jabatan";
--> statement-breakpoint
ALTER TABLE "stage_sales_orders" RENAME TO "sementara_pesanan_penjualan";
--> statement-breakpoint
ALTER TABLE "stage_payroll_lines" RENAME TO "sementara_rincian_penggajian";
--> statement-breakpoint
ALTER TABLE "stage_payment_destinations" RENAME TO "sementara_tujuan_pembayaran";
--> statement-breakpoint
ALTER TABLE "stage_hr_records" RENAME TO "sementara_dokumen_sdm";
--> statement-breakpoint
ALTER TABLE "stage_item_rates" RENAME TO "sementara_harga_item";
--> statement-breakpoint
ALTER TABLE "stage_sales_delivery_evidence" RENAME TO "sementara_bukti_serah_terima";
--> statement-breakpoint
ALTER TABLE "stage_payroll_rules" RENAME TO "sementara_aturan_penggajian";
--> statement-breakpoint
ALTER TABLE "stage_payment_settlements" RENAME TO "sementara_pembayaran";
--> statement-breakpoint
ALTER TABLE "stage_stock_balances" RENAME TO "sementara_persediaan";
--> statement-breakpoint
ALTER TABLE "stage_sales_documents" RENAME TO "sementara_dokumen_penjualan";
--> statement-breakpoint
ALTER TABLE "stage_purchase_allocations" RENAME TO "sementara_alokasi_pembelian";
--> statement-breakpoint
ALTER TABLE "stage_sales_release_lots" RENAME TO "sementara_lot_retur_lulus_mutu";
--> statement-breakpoint
ALTER TABLE "stage_purchase_commands" RENAME TO "sementara_tindakan_pengadaan";
--> statement-breakpoint
ALTER TABLE "stage_sales_ar_changes" RENAME TO "sementara_mutasi_piutang";
--> statement-breakpoint
ALTER TABLE "stage_opening_stock_sources" RENAME TO "sementara_sumber_saldo_awal_persediaan";
--> statement-breakpoint
ALTER TABLE "stage_m3_commands" RENAME TO "sementara_tindakan_penggajian_dan_pembayaran";
--> statement-breakpoint
ALTER TABLE "stage_job_rates" RENAME TO "sementara_tarif_jabatan";
--> statement-breakpoint
ALTER TABLE "stage_purchase_inspections" RENAME TO "sementara_pemeriksaan_penerimaan";
--> statement-breakpoint
ALTER TABLE "stage_sales_invoice_lines" RENAME TO "sementara_rincian_faktur_penjualan";
--> statement-breakpoint
ALTER TABLE "stage_purchase_documents" RENAME TO "sementara_dokumen_pengadaan";
--> statement-breakpoint
ALTER TABLE "stage_sales_invoices" RENAME TO "sementara_faktur_penjualan";
--> statement-breakpoint
ALTER TABLE "stage_attendance_cutoffs" RENAME TO "sementara_batas_presensi";
--> statement-breakpoint
ALTER TABLE "stage_sales_order_checks" RENAME TO "sementara_pemeriksaan_pesanan_penjualan";
--> statement-breakpoint
ALTER TABLE "stage_sales_controls" RENAME TO "sementara_pengalihan_kendali";
--> statement-breakpoint
ALTER TABLE "stage_profile_preferences" RENAME TO "sementara_pengaturan_profil";
--> statement-breakpoint
ALTER TABLE "stage_stock_movements" RENAME TO "sementara_mutasi_persediaan";
--> statement-breakpoint
ALTER TABLE "stage_payment_vouchers" RENAME TO "sementara_voucher_pembayaran";
--> statement-breakpoint
ALTER TABLE "stage_employee_placements" RENAME TO "sementara_penempatan_karyawan";
--> statement-breakpoint
ALTER TABLE "stage_document_series" RENAME TO "sementara_penomoran_dokumen";
--> statement-breakpoint
ALTER TABLE "stage_production_outputs" RENAME TO "sementara_hasil_produksi";
--> statement-breakpoint
ALTER TABLE "stage_sales_funds" RENAME TO "sementara_dana_pelanggan";
--> statement-breakpoint
ALTER TABLE "stage_purchase_history" RENAME TO "sementara_riwayat_pengadaan";
--> statement-breakpoint
ALTER TABLE "stage_production_actions" RENAME TO "sementara_tindakan_produksi";
--> statement-breakpoint
ALTER TABLE "stage_production_cost_versions" RENAME TO "sementara_biaya_produksi";
--> statement-breakpoint
ALTER TABLE "stage_payroll_batches" RENAME TO "sementara_batch_biaya_tenaga_kerja";
--> statement-breakpoint
ALTER TABLE "stage_purchase_receipts" RENAME TO "sementara_bukti_penerimaan_barang";
--> statement-breakpoint
ALTER TABLE "stage_sales_shipments" RENAME TO "sementara_surat_jalan";
--> statement-breakpoint
ALTER TABLE "stage_open_items" RENAME TO "sementara_utang_piutang";
--> statement-breakpoint
ALTER TABLE "stage_supplier_credit_notes" RENAME TO "sementara_nota_kredit_pemasok";
--> statement-breakpoint
ALTER TABLE "stage_purchase_budgets" RENAME TO "sementara_anggaran_pembelian";
--> statement-breakpoint
ALTER TABLE "stage_purchase_lines" RENAME TO "sementara_rincian_pengadaan";
--> statement-breakpoint
ALTER TABLE "stage_bank_transactions" RENAME TO "sementara_mutasi_bank";
--> statement-breakpoint
ALTER TABLE "stage_sales_refunds" RENAME TO "sementara_pengembalian_dana";
--> statement-breakpoint
ALTER TABLE "stage_posting_events" RENAME TO "sementara_pencatatan_transaksi";
--> statement-breakpoint
ALTER TABLE "stage_production_batches" RENAME TO "sementara_batch_produksi";
--> statement-breakpoint
ALTER TABLE "stage_attendance_records" RENAME TO "sementara_presensi";
--> statement-breakpoint
ALTER TABLE "stage_payroll_corrections" RENAME TO "sementara_koreksi_penggajian";
--> statement-breakpoint
ALTER TABLE "stage_payment_lines" RENAME TO "sementara_rincian_voucher_pembayaran";
--> statement-breakpoint
ALTER TABLE "stage_payment_attempts" RENAME TO "sementara_percobaan_pembayaran";
--> statement-breakpoint
ALTER TABLE "stage_payroll_line_revisions" RENAME TO "sementara_revisi_rincian_penggajian";
--> statement-breakpoint
ALTER TABLE "stage_documents" RENAME TO "sementara_dokumen";
--> statement-breakpoint
ALTER TABLE "stage_hr_history" RENAME TO "sementara_riwayat_sdm";
--> statement-breakpoint
ALTER TABLE "stage_production_inputs" RENAME TO "sementara_rincian_bahan_produksi";
--> statement-breakpoint
ALTER TABLE "stage_sales_quotes" RENAME TO "sementara_penawaran_penjualan";
--> statement-breakpoint
ALTER TABLE "stage_sales_lines" RENAME TO "sementara_rincian_pesanan_penjualan";
--> statement-breakpoint
ALTER TABLE "stage_payroll_allocations" RENAME TO "sementara_alokasi_biaya_tk";
--> statement-breakpoint
ALTER TABLE "stage_journal_lines" RENAME TO "sementara_jurnal_baris";
--> statement-breakpoint
ALTER TABLE "stage_production_review_basis" RENAME TO "sementara_dasar_tinjauan_produksi";
--> statement-breakpoint
ALTER TABLE "stage_sales_allocations" RENAME TO "sementara_alokasi_pembayaran";
--> statement-breakpoint
ALTER TABLE "stage_accounting_periods" RENAME TO "sementara_periode_akuntansi";
--> statement-breakpoint
ALTER TABLE "stage_sales_customers" RENAME TO "sementara_pelanggan";
--> statement-breakpoint
ALTER TABLE "stage_master_records" RENAME TO "sementara_data_induk";
--> statement-breakpoint
ALTER TABLE "stage_production_weighing" RENAME TO "sementara_penimbangan_tbs";
--> statement-breakpoint
ALTER TABLE "stage_supplier_invoice_keys" RENAME TO "sementara_referensi_faktur_pemasok";
--> statement-breakpoint
ALTER TABLE "stage_product_flow_adjustments" RENAME TO "sementara_penyesuaian_aliran_biaya_produk";
--> statement-breakpoint
ALTER TABLE "stage_leave_entitlements" RENAME TO "sementara_hak_cuti";
--> statement-breakpoint
ALTER TABLE "stage_sales_fund_changes" RENAME TO "sementara_mutasi_dana_pelanggan";
--> statement-breakpoint
ALTER TABLE "stage_bank_accounts" RENAME TO "sementara_kas_bank";
--> statement-breakpoint
ALTER TABLE "stage_disposition_cost_changes" RENAME TO "sementara_perubahan_biaya_disposisi";
--> statement-breakpoint
ALTER TABLE "stage_idempotency_requests" RENAME TO "sementara_kendali_permintaan_ganda";
--> statement-breakpoint
ALTER TABLE "stage_sales_credit_notes" RENAME TO "sementara_nota_kredit";
--> statement-breakpoint
ALTER TABLE "stage_audit_entries" RENAME TO "sementara_log_audit";
--> statement-breakpoint
ALTER TABLE "stage_ppe_items" RENAME TO "sementara_daftar_apd";
--> statement-breakpoint
ALTER TABLE "stage_journal_entries" RENAME TO "sementara_jurnal";
--> statement-breakpoint
ALTER TABLE "stage_payroll_runs" RENAME TO "sementara_penggajian";
--> statement-breakpoint
ALTER TABLE "stage_employees" RENAME TO "sementara_karyawan";
--> statement-breakpoint
ALTER TABLE "stage_sales_reservations" RENAME TO "sementara_pencadangan_persediaan";
--> statement-breakpoint
ALTER TABLE "stage_sales_transfers" RENAME TO "sementara_mutasi_pengiriman";
--> statement-breakpoint
ALTER TABLE "stage_sales_fulfillment_history" RENAME TO "sementara_riwayat_pemenuhan_pesanan";
--> statement-breakpoint
ALTER TABLE "stage_sales_returns" RENAME TO "sementara_retur_penjualan";
--> statement-breakpoint
ALTER TABLE "stage_purchase_returns" RENAME TO "sementara_retur_pembelian";
--> statement-breakpoint
ALTER TABLE "stage_tbs_receipt_claims" RENAME TO "sementara_kendali_penerimaan_tbs";
--> statement-breakpoint
ALTER TABLE "stage_vendor_credits" RENAME TO "sementara_kredit_pemasok";
--> statement-breakpoint
ALTER TABLE "stage_product_cost_flows" RENAME TO "sementara_aliran_biaya_produk";
--> statement-breakpoint
ALTER TABLE "stage_sales_contracts" RENAME TO "sementara_kontrak_penjualan";
