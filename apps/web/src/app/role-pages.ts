import { workflows, canRead } from "../../../../shared/hr-workflows.ts";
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
	ap = link("purchase", "Utang pemasok", "documents", "#utang"),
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
			"Rekrutmen",
			jobs,
			service("candidate", "Rekrutmen dan pelamar", "candidate"),
		),
		group(
			"Administrasi karyawan",
			employees,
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
				"exchange",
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
			"Persetujuan operasional",
			register,
			cost,
			sales,
		),
		group(
			"Persetujuan keuangan",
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

const tabs: Record<string, string> = {
	hr: "SDM",
	payroll: "Payroll",
	finance: "Finance",
	production: "Produksi",
	sales: "Penjualan",
	support: "SDM dan K3",
	reports: "Laporan dan ekspor",
	profile: "Profil dan tugas",
	purchase: "Pengadaan",
	documents: "Dokumen",
	masters: "Master data",
	stock: "Stok",
	ledger: "Buku besar",
	periods: "Periode",
};
export const purchaseRights: Record<string, string> = {
	PR: "write",
	RFQ: "buy",
	QUOTE: "buy",
	PO: "buy",
	BPB: "write",
	INV: "post",
	RET: "write",
	INS: "inspect",
	BUD: "budget",
};

// The menu and the deep-link guard share one permission model. API authorization
// remains authoritative when the active role or the document changes.
export function allowedTabs(permissions: string[]) {
 const can=(p:string)=>permissions.includes(p);
 const permitted=(key:string)=>{
  switch(key){
   case "support": return Object.values(workflows).some(flow=>canRead(flow,permissions));
   case "reports": case "profile": return can("portal.self") || can("read");
   case "sales": case "hr": case "finance": return can("read") && can(key+".read");
   case "payroll": return can("read") && (can("payroll.read") || can("payroll.batch"));
   default: return can("read");
  }
 };
 return Object.fromEntries(Object.entries(tabs).filter(([key])=>permitted(key)));
}
export function allowedDestination(tab:string, params:URLSearchParams, permissions:string[]){
 const requested=params.get("view");
 if(requested && requested!==tab)return false;
 if(tab==="dashboard")return true;
 if(!Object.hasOwn(allowedTabs(permissions),tab))return false;
 const kind=params.get("kind"), create=params.get("create");
 if(tab==="support" && kind)return Object.hasOwn(workflows,kind) && canRead(workflows[kind],permissions);
 if(tab==="purchase" && create)return Object.hasOwn(purchaseRights,create) && permissions.includes(purchaseRights[create]);
 if(tab==="payroll" && (params.has("runId")||params.has("employeeId")))return permissions.includes("payroll.read");
 return true;
}

export function accessMode(entry:Destination, permissions:string[]):"edit"|"view" {
 const [query,anchor]=(entry.suffix??"").split("#");
 const params=new URLSearchParams(query);
 const can=(...rights:string[])=>rights.some(p=>permissions.includes(p));
 function editable(){
  switch(entry.view){
   case "masters": return can("master");
   case "periods": return can("period");
   case "documents": return can("write","approve","post");
   case "dashboard": {
    if(params.get("queue")==="verify")return can("payroll.verify");
    if(params.get("queue")==="payment")return can("finance.write");
    return false;
   }
   case "profile": return can("portal.self");
   case "hr": return can("hr.write","hr.validate");
   case "support": {
    const kind=params.get("kind");
    return Object.entries(workflows).some(([key,flow])=>(!kind || key===kind) &&
     canRead(flow,permissions) && (can(flow.create) || flow.steps.some(step=>can(step.permission))));
   }
   case "finance": return anchor==="voucher" ? false : anchor==="rekonsiliasi"?can("finance.reconcile"):
    can("finance.write","finance.config","finance.approve","finance.reconcile");
   case "payroll": return can("payroll.write","payroll.verify","payroll.approve","payroll.post","payroll.batch","payroll.config");
   case "purchase": {
    const kind=params.get("create");
    if(kind)return can(purchaseRights[kind]);
    if(anchor==="anggaran")return can("budget");
    if(anchor==="utang" || anchor==="sisa-po")return false;
    return can("approve","buy","write","post","inspect","budget");
   }
   case "production": {
    if(anchor==="batch")return can("production.work");
    if(anchor==="mutu")return can("inspect");
    if(anchor==="timbang")return can("write","inspect");
    if(anchor==="biaya")return can("production.work","approve","post");
    return !anchor && can("production.work","inspect","write","approve","post");
   }
   case "sales": {
    switch(params.get("area")){
     case "laporan": return false;
     case "pengiriman": return can("write","inspect","approve");
     case "invoice": return can("finance.write","finance.reconcile","approve");
     case "pesanan": return can("sales.write","approve");
     default: return can("write","inspect","sales.write","approve","finance.write","finance.reconcile");
    }
   }
   default: return false;
  }
 }
 return editable()?"edit":"view";
}
