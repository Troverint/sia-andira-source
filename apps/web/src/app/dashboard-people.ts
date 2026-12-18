import { api, labels, type CellRow as Row } from "./workspace-api";
import { workflows } from "../../../../shared/hr-workflows";
import {
	browse as go,
	date,
	line,
	read,
	register,
	rows,
	stat,
	support,
	taskPanel,
	to,
	today,
	unique,
	type Line,
	type Panel,
	type Board,
} from "./dashboard-model";

export async function people(safety: boolean, tasks: Line[]): Promise<Board> {
	const { rows: records, employees, items } = await read("support");
	const day = today();
	const find = (kind: string) => records.filter((r) => r.kind === kind);
	const list = (rs: Row[]) =>
		rs.map((r) =>
			line(
				r.reference,
				[r.employee || workflows[String(r.kind)].label, date(r.day, true)].join(
					" · ",
				),
				r.state,
				support(String(r.kind)) + "&record=" + r.id,
			),
		);
	if (safety) {
		const courses = find("course")
			.filter((r) => String(r.day) >= day)
			.sort((a, b) => String(a.day).localeCompare(String(b.day)));
		const enrollment = find("enrollment"),
			ppe = find("ppe"),
			medical = find("medical");
		const queue = enrollment.filter((r) =>
			["Belum lulus", "Remedial"].includes(String(r.state)),
		);
		const calendar: Panel = {
			title: "Pelatihan mendatang",
			link: go("Jadwalkan", "support&kind=course"),
			lines: courses.map((r) =>
				line(
					r.title,
					String(r.reference),
					date(r.day, true),
					support("course") + "&record=" + r.id,
				),
			),
			empty:
				"Belum ada pelatihan terjadwal. Buat jadwal sebelum mendaftarkan peserta.",
		};
		return {
			action: go("Ajukan penyerahan APD", "support&kind=ppe"),
			metrics: [
				stat(
					"Jadwal pelatihan",
					courses.length,
					"Mulai hari ini",
					"periods",
					support("course"),
				),
				stat(
					"Perlu remedial",
					queue.length,
					enrollment.length + " catatan peserta",
					"hr",
					support("enrollment"),
				),
				stat(
					"APD belum diterima",
					ppe.filter((r) => r.state === "Dikeluarkan").length,
					items.length + " jenis APD aktif",
					"stock",
					support("ppe"),
				),
				stat(
					"Perlu tindak lanjut",
					medical.filter((r) => r.state === "Tindak lanjut").length,
					"Pemeriksaan kesehatan",
					"medical",
					support("medical"),
				),
			],
			flow: [
				go("Pelatihan", "support&kind=course"),
				go("Sertifikasi", "support&kind=enrollment"),
				go("Fasilitas", "support&kind=facility"),
				go("Laporan K3", "support&kind=safety"),
			],
			panels: [
				{
					title: "Keselamatan kerja",
					link: go("Laporan unit", "reports&report=safety"),
					lines: [
						line(
							"Fasilitas keselamatan",
							"Inventaris fasilitas K3",
							find("facility").length + " catatan",
							support("facility"),
						),
						line(
							"Penyerahan APD",
							ppe.filter((r) => r.state === "Diminta").length +
								" menunggu gudang",
							ppe.filter((r) => r.state === "Diserahkan").length +
								" diserahkan",
							support("ppe"),
						),
						line(
							"Pemeriksaan kesehatan",
							"Riwayat per karyawan",
							medical.length + " catatan",
							support("medical"),
						),
						line(
							"Laporan K3",
							"Tinjauan manajemen",
							find("safety").filter((r) => r.state === "Diajukan").length +
								" diajukan",
							support("safety"),
						),
					],
				},
				tasks.length ? taskPanel(tasks) : calendar,
				...(tasks.length ? [calendar] : []),
				...(queue.length
					? [
							{
								title: "Hasil pelatihan",
								link: register("support&kind=enrollment"),
								lines: list(queue),
							},
						]
					: []),
			],
		};
	}
	const contracts = find("contract"),
		bpjs = find("bpjs").filter(
			(r) => r.state === "Aktif" && String(r.day) <= day,
		);
	const leaving = find("leave").filter((r) => r.state === "Diajukan");
	const deadline = new Date(Date.parse(day) + 35 * 86400000)
		.toISOString()
		.slice(0, 10);
	const expires = contracts.filter(
		(r) =>
			r.state === "Disetujui" && r.ends && r.ends >= day && r.ends <= deadline,
	);
	const covered = new Set(bpjs.map((r) => r.employee_id));
	const missing = employees.filter((r) => !covered.has(r.id));
	const submitted = contracts.filter((r) => r.state === "Diajukan").length;
	return {
		action: go("Kelola kontrak", "support&kind=contract"),
		metrics: [
			stat("Karyawan", employees.length, "Terdaftar di unit", "hr", to("hr")),
			stat(
				"Kontrak berakhir",
				expires.length,
				"Dalam 35 hari ke depan",
				"contract",
				support("contract"),
			),
			stat(
				"Cuti dan izin",
				leaving.length,
				"Menunggu persetujuan",
				"periods",
				support("leave"),
			),
			stat(
				"Tanpa BPJS aktif",
				missing.length,
				unique(bpjs, "employee_id") + " karyawan terdaftar aktif",
				"support",
				support("bpjs"),
			),
		],
		flow: [
			go("Karyawan", "hr"),
			go("Kontrak kerja", "support&kind=contract"),
			go("BPJS", "support&kind=bpjs"),
			go("Cuti dan izin", "support&kind=leave"),
		],
		panels: [
			{
				title: "Administrasi karyawan",
				link: go("Laporan kontrak", "reports&report=employment"),
				lines: [
					line(
						"Kontrak kerja",
						submitted + " menunggu persetujuan",
						contracts.length + " dokumen",
						support("contract"),
					),
					line(
						"Perubahan identitas",
						"Perubahan data karyawan",
						find("identity").filter((r) => r.state === "Diajukan").length +
							" diajukan",
						support("identity"),
					),
					line(
						"Cuti dan pengganti",
						"Kuota dan penugasan pengganti",
						leaving.length + " diajukan",
						support("leave"),
					),
				],
			},
			{
				title: "Tanpa BPJS aktif",
				link: go("Kelola BPJS", "support&kind=bpjs"),
				lines: missing.map((r) =>
					line(
						r.name,
						String(r.number),
						"Daftarkan",
						support("bpjs") + "&employee=" + r.id,
					),
				),
				empty: employees.length
					? "Semua karyawan memiliki catatan BPJS aktif."
					: "Belum ada karyawan di unit ini.",
			},
			...(tasks.length ? [taskPanel(tasks)] : []),
			...(expires.length
				? [
						{
							title: "Kontrak mendekati akhir",
							lines: expires.map((r) =>
								line(
									r.employee,
									String(r.reference),
									date(r.ends, true),
									support("contract") + "&record=" + r.id,
								),
							),
							link: register("support&kind=contract"),
						},
					]
				: []),
		],
	};
}

export async function system(): Promise<Board> {
	const [access, master, periods] = await Promise.all([
		api<{ users: number; active: number; roles: Row[] }>("dashboard/access"),
		rows("masters"),
		rows("accounting/periods"),
	]);
	const total = master.filter((m) => m.active).length;
	return {
		action: go("Kelola master", "masters"),
		metrics: [
			stat(
				"Pengguna unit",
				access.users,
				"Akun dengan penugasan",
				"hr",
				"#akses",
			),
			stat(
				"Pengguna aktif",
				access.active,
				access.users - access.active + " akun nonaktif",
				"check",
				"#akses",
			),
			stat(
				"Peran akses",
				access.roles.length,
				"Peran dengan penugasan",
				"support",
				"#akses",
			),
			stat(
				"Master aktif",
				total,
				"Dari " + master.length + " data master",
				"masters",
				to("masters"),
			),
		],
		flow: [
			go("Daftar master", "masters"),
			go("Anggaran", "purchase&create=BUD"),
			go("Periode", "periods"),
			go("Aturan payroll", "payroll"),
		],
		panels: [
			{
				title: "Data master per jenis",
				link: register("masters"),
				lines: [...new Set(master.map((r) => String(r.kind)))].map((k) => {
					const match = master.filter((r) => r.kind === k);
					return line(
						labels[k] ?? k,
						match.length + " data",
						match.filter((r) => r.active).length + " aktif",
						to("masters&category=" + encodeURIComponent(k)),
					);
				}),
				limit: 6,
			},
			{
				title: "Periode seluruh unit",
				link: go("Kelola periode", "periods"),
				lines: periods.map((r) =>
					line(
						r.month_key,
						"Periode akuntansi",
						Number(r.closed) ? "Ditutup" : "Terbuka",
						to("periods"),
					),
				),
				empty: "Belum ada periode akuntansi.",
			},
			{
				title: "Penugasan per peran",
				id: "akses",
				limit: 5,
				lines: access.roles.map((r) =>
					line(
						String(r.role).toUpperCase(),
						r.inactive + " akun nonaktif",
						r.active + " aktif",
					),
				),
			},
		],
	};
}
