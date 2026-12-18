import type { DemoRole } from "../../../../shared/demo-accounts";

export type Destination = {
	view: string;
	label: string;
	icon?: string;
	suffix?: string;
};
export type Group = { title: string; entries: Destination[] };
const group = (title: string, ...entries: Destination[]) => ({
	title,
	entries,
});
export const link = (
	view: string,
	label: string,
	icon?: string,
	suffix?: string,
): Destination => ({ view, label, icon, suffix });
export const urlOf = (entry: Destination) =>
	"/workspace?view=" + entry.view + (entry.suffix ?? "");
const service = (kind: string, label: string, icon = "support") =>
	link("support", label, icon, "&kind=" + kind);
const order = (kind: string, label: string) =>
	link(
		"purchase",
		label,
		(
			{
				RFQ: "documents",
				QUOTE: "contract",
				INV: "payroll",
				BPB: "truck",
				RET: "revision",
				INS: "scale",
			} as Record<string, string>
		)[kind] ?? "purchase",
		"&create=" + kind,
	);
const mill = (area: string, label: string, icon = "production") =>
	link("production", label, icon, "#" + area);
const sale = (area: string, label: string, icon = "sales") =>
	link("sales", label, icon, "&area=" + area);
const stock = link("stock", "Stok"),
	ledger = link("ledger", "Buku besar"),
	dates = link("periods", "Periode"),
	master = link("masters", "Master data"),
	docs = link("documents", "Dokumen saldo awal"),
	cash = link("finance", "Kas dan bank"),
	reconcile = link("finance", "Rekonsiliasi bank", "exchange", "#rekonsiliasi"),
	receipts = link("purchase", "Sisa penerimaan PO", "stock", "#sisa-po"),
	register = link(
		"purchase",
		"Dokumen pengadaan",
		"documents",
		"#dokumen-beli",
	),
	budget = link("purchase", "Anggaran", "finance", "#anggaran"),
	ap = link("purchase", "Utang pemasok", "finance", "#utang"),
	invoice = sale("invoice", "Invoice dan kas", "documents"),
	sales = sale("pesanan", "Pesanan pelanggan"),
	delivery = sale("pengiriman", "Pengiriman", "truck"),
	qc = mill("mutu", "Pemeriksaan mutu", "support"),
	tbs = mill("timbang", "Timbang TBS", "scale"),
	history = mill("riwayat-produksi", "Riwayat produksi", "documents"),
	lots = mill("karantina", "Hasil dan karantina", "stock"),
	cost = mill("biaya", "Tinjauan biaya", "ledger"),
	contract = service("contract", "Kontrak kerja", "contract"),
	leave = service("leave", "Cuti dan izin", "periods"),
	employees = link("hr", "Karyawan dan presensi"),
	ppe = service("ppe", "Penyerahan APD"),
	field = service("fieldwork", "Presensi dan panen", "checkList"),
	training = service("course", "Jadwal pelatihan", "periods"),
	k3 = service("safety", "Laporan K3", "documents"),
	jobs = service("vacancy", "Kebutuhan tenaga kerja", "hr"),
	review = service("performance", "Penilaian kinerja", "reports"),
	payroll = link("payroll", "Payroll dan riwayat"),
	reports = link("reports", "Laporan dan ekspor"),
	profile = link("profile", "Profil dan tugas");

type Page = { name: string; groups: Group[] };
const page = (name: string, ...groups: Group[]): Page => ({ name, groups });
const pages: Record<DemoRole, Page> = {
	hrd: page(
		"HRD",
		group(
			"Sumber daya manusia",
			employees,
			jobs,
			service("candidate", "Rekrutmen dan pelamar", "candidate"),
			contract,
			leave,
			review,
			field,
		),
		group("Penggajian", payroll),
	),
	hrga: page(
		"HRGA",
		group(
			"Administrasi karyawan",
			employees,
			contract,
			service("bpjs", "Kepesertaan BPJS"),
			service("identity", "Perubahan identitas", "profile"),
		),
		group("Waktu kerja", leave, field),
	),
	hse: page(
		"HSE",
		group(
			"Kompetensi",
			training,
			service("enrollment", "Peserta dan sertifikasi", "hr"),
		),
		group(
			"Keselamatan kerja",
			service("facility", "Fasilitas K3", "unit"),
			ppe,
			service("medical", "Kesehatan kerja", "medical"),
			k3,
			stock,
		),
	),
	mandor: page("Mandor"),
	finance: page(
		"Finance",
		group(
			"Penggajian",
			link(
				"dashboard",
				"Verifikasi payroll",
				"profile",
				"&queue=verify#periode-payroll",
			),
			link(
				"dashboard",
				"Pembayaran gaji",
				"finance",
				"&queue=payment#periode-payroll",
			),
			link("payroll", "Komponen dan alokasi"),
		),
		group(
			"Kas dan bank",
			link("finance", "Voucher dan rekonsiliasi"),
			ap,
			invoice,
		),
	),
	manajer: page(
		"Manajemen",
		group(
			"Persetujuan",
			register,
			cost,
			sales,
			link("finance", "Voucher pembayaran"),
			payroll,
		),
		group("Pengawasan", budget, k3, review, jobs),
	),
	pengadaan: page(
		"Pengadaan",
		group(
			"Pembelian",
			order("RFQ", "Permintaan penawaran"),
			order("QUOTE", "Penawaran pemasok"),
			order("PO", "Pesanan pembelian"),
			register,
		),
		group("Pemantauan", receipts, budget, ap, stock),
	),
	gudang: page(
		"Gudang",
		group(
			"Penerimaan",
			receipts,
			order("BPB", "Penerimaan barang"),
			order("RET", "Retur pemasok"),
		),
		group(
			"Persediaan",
			stock,
			order("PR", "Permintaan pembelian"),
			docs,
			ppe,
			delivery,
			ledger,
		),
	),
	produksi: page(
		"Produksi",
		group(
			"Pengolahan",
			mill("batch", "Pengolahan batch", "batch"),
			mill("laporan-batch", "Laporan per hari", "reports"),
			lots,
			cost,
		),
		group("Penelusuran", history, stock),
	),
	qc: page(
		"QC",
		group("Kontrol mutu", tbs, qc, lots, history),
		group("Persediaan", stock, order("INS", "Pengesahan timbang")),
	),
	sales: page(
		"Penjualan",
		group(
			"Pendapatan",
			sales,
			delivery,
			invoice,
			sale("laporan", "Laporan piutang", "reports"),
		),
		group("Persediaan", stock, history),
	),
	treasury: page(
		"Treasury",
		group(
			"Kas dan bank",
			reconcile,
			cash,
			link("finance", "Daftar voucher", "documents", "#voucher"),
		),
		group("Pencatatan", invoice, ap, ledger),
	),
	akuntansi: page(
		"Akuntansi",
		group("Pembukuan", ledger, dates, docs),
		group(
			"Biaya dan kewajiban",
			order("INV", "Invoice pemasok"),
			ap,
			cost,
			stock,
		),
	),
	auditor: page(
		"Audit",
		group("Penelusuran", ledger, dates, docs, stock),
		group("Siklus transaksi", register, history, invoice, payroll, reconcile),
	),
	admin: page(
		"Sistem",
		group("Administrasi", master, dates, docs, budget),
		group("Konfigurasi", cash, payroll, ledger),
	),
};
export const pageFor = (role: string): Page =>
	Object.hasOwn(pages, role) ? pages[role as DemoRole] : page("Ruang kerja");
export function menuFor(role: string, items: Record<string, string>) {
	const config = pageFor(role);
	const main = [
		group("Ringkasan", link("dashboard", "Dashboard " + config.name)),
		...config.groups,
		group("Ruang kerja", reports, profile),
	];
	const keys = new Set(main.flatMap((g) => g.entries.map((e) => e.view)));
	const extra = Object.keys(items)
		.filter(
			(key) => !keys.has(key) && !(key === "support" && role === "mandor"),
		)
		.map((key) => link(key, items[key]));
	if (extra.length) main.push(group("Modul lainnya", ...extra));
	return main;
}
