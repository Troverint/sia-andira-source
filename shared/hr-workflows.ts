// Field and transition definitions are shared by the portal and enforced again by the API.
export function historyWarning(day: string, latest: string) {
	if (!day || !latest || day >= latest) return "";
	return (
		"Tetap di akun ini. Tanggal tindakan lebih awal dari riwayat terakhir (" +
		latest.split("-").reverse().join("/") +
		"). Periksa Riwayat dokumen dan isi Tanggal tindakan pada tanggal tersebut atau sesudahnya. Jika riwayat salah, hubungi pembuat dokumen. Jangan buat dokumen baru."
	);
}
export function contractWarning(
	months: string[],
	start: string,
	end?: string | null,
) {
	if (!start) return "";
	if (end && end < start)
		return "HRGA perlu mengisi Berlaku sampai pada atau setelah Tanggal efektif.";
	const month = months.find(
		(m) => m >= start.slice(0, 7) && (!end || m <= end.slice(0, 7)),
	);
	if (!month) return "";
	const period = new Date(month + "-01T00:00:00Z").toLocaleDateString("id-ID", {
		month: "long",
		year: "numeric",
		timeZone: "UTC",
	});
	return (
		"Presensi " +
		period +
		" sudah ditutup. HRGA perlu memilih tanggal kontrak yang tidak mencakup bulan tertutup. Jika tanggal asli wajib dipakai, hubungi HRD."
	);
}
export type FieldSpec = {
	key: string;
	label: string;
	type?: string;
	options?: string[];
};
const f = (
	key: string,
	label: string,
	type = "text",
	options?: string[],
): FieldSpec => ({ key, label, type, options });
const choice = (key: string, label: string, ...values: string[]) =>
	f(key, label, "choice", values);
const title = (label: string) => f("title", label),
	emp = f("employeeId", "Karyawan", "employee"),
	note = f("note", "Catatan", "note"),
	end = f("end", "Berlaku sampai", "date"),
	salary = f("salary", "Gaji per bulan (Rp)", "amount");
export const actionLabels: Record<string, string> = {
	approve: "Setujui",
 consider: "Pertimbangkan",
 deactivate: "Nonaktifkan karyawan",
	reject: "Kembalikan",
	offer: "Tawarkan posisi",
 negotiate:"Negosiasi gaji",
 acceptPay:"Setujui permintaan",
 counterPay:"Berikan penawaran balik",
 declinePay:"Tolak kenaikan · pertahankan penawaran",
 waitPay:"Pertimbangkan penawaran",
	hire: "Terima sebagai karyawan",
	pass: "Catat kelulusan",
	fail: "Catat belum lulus",
	remedial: "Jadwalkan remedial",
	follow: "Catat tindak lanjut",
	issue: "Posting barang keluar",
	receive: "Konfirmasi penyerahan",
	end: "Akhiri kepesertaan",
	archive: "Arsipkan",
	close: "Tutup lowongan",
	withdraw: "Batalkan catatan",
	amend: "Ubah pengajuan",
	resubmit: "Ajukan kembali",
	reviseDates: "Revisi tanggal kontrak",
};
export type Step = {
	action: string;
	from: string[];
	to: string;
	permission: string;
	fields: FieldSpec[];
};
function step(
	action: string,
	from: string,
	to: string,
	permission: string,
	fields: FieldSpec[] = [],
): Step {
	return { action, from: from.split("|"), to, permission, fields };
}
export type Workflow = {
	label: string;
	group: string;
	create: string;
	read: string[];
	initial: string;
	fields: FieldSpec[];
	steps: Step[];
};
function workflow(
	label: string,
	group: string,
	create: string,
	read: string[],
	initial: string,
	fields: FieldSpec[],
	steps: Step[] = [],
): Workflow {
	return {
		label,
		group,
		create,
		read: [...new Set([create, ...read])],
		initial,
		fields,
		steps,
	};
}
const hrd = "hr.validate",
	hrga = "hr.write",
	hse = "safety.manage",
	manager = "approve",
	store = "write";
const review = (by: string) => [
	step("approve", "Diajukan", "Disetujui", by),
step("consider", "Diajukan", "Diajukan", by),
	step("reject", "Diajukan", "Dikembalikan", by),
];
export const workflows: Record<string, Workflow> = {
	fieldwork: workflow(
		"Presensi dan panen harian",
		"Lapangan",
		"field.write",
		[hrd],
		"Diajukan",
		[
			emp,
			f("harvest", "Hasil panen TBS (kg)", "quantity"),
			f("overtime", "Jam lembur", "hours"),
			f("batchRef", "Referensi batch produksi (opsional)", "batchRef"),
			note,
		],
		[
			...review(hrd),
			step("withdraw", "Diajukan|Dikembalikan", "Dibatalkan", "field.write"),
		],
	),
	vacancy: workflow(
		"Kebutuhan tenaga kerja",
		"Rekrutmen",
		hrd,
		[manager],
		"Diajukan",
		[title("Jabatan yang dibutuhkan"), f("grade","Golongan (grade)"), f("headcount","Jumlah orang yang dibutuhkan","integer"), salary],
		[...review(manager), step("close", "Disetujui", "Ditutup", hrd)],
	),
	candidate: workflow(
		"Pelamar", "Rekrutmen", hrd, [manager],
		"Seleksi",
		[f("parentId", "Lowongan disetujui", "vacancy"), title("Nama pelamar")],
		[
			step("offer", "Seleksi", "Ditawari", hrd, [
				f("offeredSalary", "Gaji yang ditawarkan per bulan (Rp)", "amount"),
			]),
			step("negotiate","Ditawari","Negosiasi",hrd,[f("requestedSalary","Permintaan pelamar per bulan (Rp)","amount")]),
 step("waitPay","Ditawari","Ditawari",hrd),
 step("acceptPay","Negosiasi","Ditawari",manager),
 step("counterPay","Negosiasi","Ditawari",manager,[f("counterSalary","Penawaran balik per bulan (Rp)","amount")]),
 step("declinePay","Negosiasi","Ditawari",manager),
 step("reject", "Seleksi|Ditawari", "Ditolak", hrd),
step("consider", "Seleksi", "Seleksi", hrd),
step("deactivate", "Diterima", "Nonaktif", hrd),
			step("hire", "Ditawari", "Diterima", hrd, [
				f("number", "Nomor karyawan"),
			]),
		],
	),
	contract: workflow(
		"Kontrak dan penempatan",
		"Administrasi",
		hrga,
		[hrd],
		"Diajukan",
		[
			emp,
			title("Jabatan"),
			f("grade", "Grade"),
			choice("contractType", "Jenis kontrak", "PKWT", "PKWTT"),
			f("centerId", "Pusat biaya", "center"),
			salary,
			{ ...end, type: "optionalDate" },
		],
		[
			...review(hrd),
			step("reviseDates", "Diajukan|Dikembalikan", "Diajukan", hrga, [
				f("effectiveDate", "Tanggal efektif baru", "date"),
				{ ...end, type: "optionalDate" },
			]),
			step("end", "Disetujui", "Berakhir", hrd),
		],
	),
	bpjs: workflow(
		"Kepesertaan BPJS",
		"Administrasi",
		hrga,
		[hrd],
		"Aktif",
		[
			emp,
			title("Nomor kepesertaan"),
			choice("program", "Program", "Kesehatan", "Ketenagakerjaan"),
		],
		[step("end", "Aktif", "Berakhir", hrga)],
	),
	identity: workflow(
		"Perubahan identitas",
		"Administrasi",
		hrga,
		[hrd],
		"Diajukan",
		[emp, title("Nama baru"), note],
		review(hrd),
	),
	leave: workflow(
		"Cuti dan pengganti",
		"Administrasi",
		hrga,
		[hrd],
		"Diajukan",
		[
			emp,
			f("substitute", "Karyawan pengganti", "employee"),
			end,
			choice("pay", "Jenis cuti", "Berbayar", "Tidak berbayar"),
			note,
		],
		review(hrd),
	),
	course: workflow("Jadwal pelatihan", "Kompetensi", hse, [hrd], "Terjadwal", [
		title("Nama pelatihan"),
		choice("category", "Jenis pelatihan", "Umum", "K3"),
	]),
	enrollment: workflow(
		"Peserta dan sertifikasi",
		"Kompetensi",
		hse,
		[hrd],
		"Terdaftar",
		[f("parentId", "Pelatihan", "course"), emp],
		[
			step("pass", "Terdaftar|Remedial", "Lulus", hse, [
				f("certificate", "Nomor sertifikat"),
				f("expiry", "Berlaku sampai", "date"),
			]),
			step("fail", "Terdaftar|Remedial", "Belum lulus", hse),
			step("remedial", "Belum lulus", "Remedial", hse),
			step("follow", "Eskalasi HRD", "Ditindaklanjuti", hrd),
		],
	),
	facility: workflow(
		"Fasilitas keselamatan",
		"K3 dan APD",
		hse,
		[],
		"Tercatat",
		[
			title("Nama fasilitas"),
			f("location", "Lokasi fasilitas"),
			choice("condition", "Kondisi", "Baik", "Perlu perbaikan", "Rusak"),
		],
	),
	medical: workflow(
		"Pemeriksaan kesehatan",
		"K3 dan APD",
		hse,
		[hrd],
		"Tercatat",
		[
			emp,
			title("Jenis pemeriksaan"),
			choice("fitness", "Kelayakan kerja", "Layak", "Tindak lanjut"),
			f("next", "Pemeriksaan berikutnya", "date"),
			note,
		],
		[step("follow", "Tindak lanjut", "Ditindaklanjuti", hrd)],
	),
	safety: workflow(
		"Laporan K3",
		"K3 dan APD",
		hse,
		[manager],
		"Diajukan",
		[title("Judul laporan"), note],
		[
			step("archive", "Diajukan", "Diarsipkan", manager),
			step("reject", "Diajukan", "Perlu tindakan", manager),
			step("follow", "Perlu tindakan", "Diajukan", hse),
		],
	),
	ppe: workflow(
		"Penyerahan APD",
		"K3 dan APD",
		hse,
		[store, "master", "post"],
		"Diminta",
		[
			emp,
			f("itemId", "Barang APD", "item"),
			f("locationId", "Gudang", "location"),
			f("lot", "Lot persediaan"),
			f("quantity", "Jumlah (buah)", "integer"),
		],
		[
			step("issue", "Diminta", "Dikeluarkan", store),
			step("receive", "Dikeluarkan", "Diserahkan", hse),
		],
	),
	performance: workflow(
		"Penilaian kinerja",
		"Kinerja",
		hrd,
		[manager],
		"Diajukan",
		[
			emp,
			title("Periode atau kegiatan penilaian"),
			f("kpi", "Nilai KPI (0–100)", "score"),
			f("competency", "Nilai kompetensi (0–100)", "score"),
			note,
		],
		review(manager),
	),
};
for (const kind of [
	"fieldwork",
	"vacancy",
	"contract",
	"performance",
	"leave",
	"identity",
]) {
	const flow = workflows[kind];
	const editable = flow.fields.filter(
		(s) => !["employeeId", "parentId"].includes(s.key),
	);
	flow.steps.push(
		...(kind === "fieldwork"
			? []
			: [step("withdraw", "Diajukan|Dikembalikan", "Dibatalkan", flow.create)]),
		step("amend", "Diajukan", "Diajukan", flow.create, editable),
		step("resubmit", "Dikembalikan", "Diajukan", flow.create, editable),
	);
}
export function canRead(flow: Workflow, permissions: string[]) {
	return flow.read.some((p) => permissions.includes(p));
}

export const contractTypes: Record<string,string> = {
 PKWT: "Waktu tertentu (PKWT)",
 PKWTT: "Tetap (PKWTT)",
};
// Inclusive term. If the anniversary does not exist, use the final day of its month.
export function contractEnd(start:string,months:number) {
 if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !Number.isInteger(months) || months<1 || months>1200) return "";
 const [year,month,day]=start.split("-").map(Number);
 const last = new Date(Date.UTC(year,month+months,0));
 if(last.getUTCFullYear()>9999)return "";
 const end=new Date(Date.UTC(year,month-1+months,Math.min(day-1,last.getUTCDate())));
 return end.toISOString().slice(0,10);
}
