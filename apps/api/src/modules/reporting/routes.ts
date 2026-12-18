import { postedAllocations } from "../m3/payroll-read-model.ts";
import type { Pool } from "mariadb";
import { fail } from "../../core/foundation.ts";
import { date } from "../purchase/common.ts";
import { scoped, type App } from "../m3/shared.ts";
type Report = { permissions: string[]; sql: string; columns: string[] };
const reports: Record<string, Report> = {
	payroll: {
		permissions: ["payroll.read"],
		columns: [
			"ID",
			"Payroll_asal",
			"Tanggal",
			"Periode",
			"Jenis",
			"Status",
			"Bruto",
			"Neto",
		],
		sql: `SELECT * FROM (SELECT r.unit_code,r.id ID,r.id Payroll_asal,r.posting_date Tanggal,r.month_key Periode,r.kind Jenis,r.state Status,SUM(l.gross) Bruto,SUM(l.take_home) Neto
 FROM payroll_runs r LEFT JOIN payroll_lines l ON l.run_id=r.id GROUP BY r.id
 UNION ALL SELECT r.unit_code,CONCAT('K-',c.id),r.id,c.posting_date,r.month_key,CONCAT('Koreksi ',r.kind),c.state,c.cost_delta,c.cost_delta-c.tax_delta
 FROM payroll_corrections c JOIN payroll_runs r ON r.id=c.run_id WHERE c.state='posted') movements WHERE unit_code=?`,
	},
	costs: {
		permissions: ["payroll.read", "finance.read"],
		columns: ["ID", "Tanggal", "Pusat", "Kategori", "Nominal"],
		sql: `SELECT IF(a.correction_id=0,CONCAT(a.line_id,'-',a.sequence),CONCAT('K-',a.correction_id)) ID,a.posting_date Tanggal,m.name Pusat,a.category Kategori,a.amount Nominal
 FROM ${postedAllocations} a JOIN master_records m ON m.id=a.center_id WHERE a.unit_code=?`,
	},
	attendance: {
		permissions: ["hr.read"],
		columns: ["ID", "Tanggal", "Karyawan", "Status", "Lembur"],
		sql: "SELECT t.id ID,t.day Tanggal,e.name Karyawan,t.status Status,t.overtime Lembur FROM attendance_records t JOIN employees e ON e.id=t.employee_id WHERE e.unit_code=?",
	},
	purchases: {
		permissions: ["buy", "finance.read", "post"],
		columns: ["ID", "Tanggal", "Referensi", "Jenis", "Status", "Lokasi"],
		sql: "SELECT d.id ID,d.effective_date Tanggal,d.reference Referensi,d.kind Jenis,d.state Status,m.code Lokasi FROM purchase_documents d LEFT JOIN purchase_documents parent ON parent.id=d.parent_id LEFT JOIN master_records m ON m.id=COALESCE(d.location_id,parent.location_id) WHERE d.unit_code=?",
	},
	production: {
		permissions: ["production.work", "inspect", "approve"],
		columns: ["ID", "Tanggal", "Referensi", "Jenis"],
		sql: "SELECT id ID,day Tanggal,reference Referensi,kind Jenis FROM production_actions WHERE unit_code=?",
	},
	sales: {
		permissions: ["sales.read"],
		columns: ["ID", "Tanggal", "Referensi", "Jenis"],
		sql: "SELECT id ID,day Tanggal,reference Referensi,kind Jenis FROM sales_documents WHERE unit_code=?",
	},
};
type HRReport = {
	kinds: string[];
	permissions: string[];
	fields: Record<string, string>;
};
const hrReports: Record<string, HRReport> = {
	fieldwork: {
		kinds: ["fieldwork"],
		permissions: ["field.write", "hr.validate"],
		fields: {
			Panen_kg: "JSON_VALUE(r.details,'$.harvest')",
			Lembur_jam: "JSON_VALUE(r.details,'$.overtime')",
			Batch: "JSON_VALUE(r.details,'$.batchRef')",
		},
	},
	performance: {
		kinds: ["performance"],
		permissions: ["hr.validate", "approve"],
		fields: {
			Periode: "r.title",
			KPI: "JSON_VALUE(r.details,'$.kpi')",
			Kompetensi: "JSON_VALUE(r.details,'$.competency')",
			Rekomendasi: "JSON_VALUE(r.details,'$.note')",
		},
	},
	leave: {
		kinds: ["leave"],
		permissions: ["hr.read"],
		fields: {
			Sampai: "JSON_VALUE(r.details,'$.end')",
			Pembayaran: "JSON_VALUE(r.details,'$.pay')",
		},
	},
	safety: {
		kinds: ["safety", "facility", "ppe"],
		permissions: ["safety.manage", "approve"],
		fields: {
			Kegiatan: "r.title",
			Lot: "JSON_VALUE(r.details,'$.lot')",
			Jumlah: "JSON_VALUE(r.details,'$.quantity')",
			Event: "JSON_VALUE(r.details,'$.event')",
		},
	},
	skills: {
		kinds: ["course", "enrollment"],
		permissions: ["safety.manage", "hr.validate"],
		fields: {
			Pelatihan: "r.title",
			Sertifikat: "JSON_VALUE(r.details,'$.certificate')",
			Kedaluwarsa: "JSON_VALUE(r.details,'$.expiry')",
		},
	},
	employment: {
		kinds: ["contract", "bpjs"],
		permissions: ["hr.read"],
		fields: {
			Jabatan: "CASE WHEN r.kind='contract' THEN r.title END",
			Grade: "JSON_VALUE(r.details,'$.grade')",
			Kontrak: "JSON_VALUE(r.details,'$.contractType')",
			Program: "JSON_VALUE(r.details,'$.program')",
			Sampai:
				"COALESCE(JSON_VALUE(r.details,'$.end'),JSON_VALUE(r.details,'$.ended'))",
		},
	},
};
for (const [name, { kinds, permissions, fields }] of Object.entries(
	hrReports,
)) {
	const extra = Object.entries(fields).map(
		([alias, expression]) => `${expression} ${alias}`,
	);
	const kindsSQL = kinds.map((k) => `'${k}'`).join(",");
	reports[name] = {
		permissions,
		columns: [
			"ID",
			"Tanggal",
			"Referensi",
			"Jenis",
			"Karyawan",
			"Status",
			...Object.keys(fields),
		],
		sql: `SELECT r.id ID,r.day Tanggal,r.reference Referensi,r.kind Jenis,e.name Karyawan,r.state Status,${extra.join(",")} FROM hr_records r LEFT JOIN employees e ON e.id=r.employee_id WHERE r.unit_code=? AND r.kind IN (${kindsSQL})`,
	};
}
function cell(v: unknown) {
	const s = String(v ?? "");
	return (
		'"' +
		(/^[\s]*[=+@-]|^[\t\r\n]/.test(s) ? "'" : "") +
		s.replaceAll('"', '""') +
		'"'
	);
}
export function reportingRoutes(app: App, pool: Pool) {
	const run = scoped(pool);
	app.get("/reports", (req) =>
		run(req, "portal.self", async (_db, a) =>
			Object.keys(reports).filter((k) =>
				reports[k].permissions.some((p) => a.permissions.includes(p)),
			),
		),
	);
	app.get("/reports/:name", async (req, reply) => {
		const path = (req.params as { name: string }).name,
			csv = path.endsWith(".csv"),
			name = csv ? path.slice(0, -4) : path;
		const result = await run(req, "portal.self", async (db, a) => {
			const config = Object.hasOwn(reports, name) ? reports[name] : null;
			if (!config) fail(404, "Laporan tidak dikenal.");
			if (!config.permissions.some((p) => a.permissions.includes(p)))
				fail(403, "Laporan dibatasi menurut peran.");
			const q = req.query as Record<string, string>;
			if (q.unit && q.unit !== a.unit)
				fail(403, "Laporan hanya tersedia untuk unit aktif.");
			const from = q.from ? date(q.from) : "1000-01-01",
				to = q.to ? date(q.to) : "9999-12-31";
			if (to < from) fail(422, "Rentang laporan terbalik.");
			const page = Number(q.page ?? 1);
			if (!Number.isSafeInteger(page) || page < 1 || page > 1000000)
				fail(422, "Halaman tidak valid.");
			const columns = config.columns,
				projection = columns
					.map((c) =>
						c === "Tanggal" ? "DATE_FORMAT(Tanggal,'%Y-%m-%d') Tanggal" : c,
					)
					.join(",");
			const bind: (string | number)[] = [a.unit, from, to];
			let base =
				" FROM (" + config.sql + ") report WHERE Tanggal BETWEEN ? AND ?";
			if (q.location) {
				if (
					name !== "purchases" ||
					typeof q.location !== "string" ||
					q.location.length > 40
				)
					fail(422, "Filter lokasi tidak sesuai laporan.");
				base += " AND Lokasi=?";
				bind.push(q.location);
			}
			const query =
				"SELECT " + projection + base + " ORDER BY Tanggal DESC, ID DESC";
			const aggregate = columns.filter((c) =>
				[
					"Bruto",
					"Neto",
					"Nominal",
					"Lembur",
					"Lembur_jam",
					"Panen_kg",
				].includes(c),
			);
			const [totals] = csv
				? [{}]
				: await db.query(
						"SELECT CAST(COUNT(*) AS CHAR) Dokumen" +
							aggregate
								.map((c) => {
									const source =
										name === "fieldwork"
											? "CASE WHEN Status='Disetujui' THEN " + c + " END"
											: c;
									return (
										",COALESCE(SUM(CAST(" +
										source +
										" AS DECIMAL(24,3))),0) " +
										c
									);
								})
								.join("") +
							base,
						bind,
					);
			const rows = await db.query(
				query + (csv ? "" : " LIMIT 51 OFFSET ?"),
				csv ? bind : [...bind, (page - 1) * 50],
			);
			return {
				columns,
				rows: csv ? rows : rows.slice(0, 50),
				more: !csv && rows.length > 50,
				unit: a.unit,
				generatedAt: new Date().toISOString(),
				totals,
			};
		});
		if (csv) {
			reply
				.type("text/csv; charset=utf-8")
				.header(
					"Content-Disposition",
					`attachment; filename="andira-${name}.csv"`,
				);
			return (
				"\uFEFF" +
				[
					result.columns,
					...result.rows.map((row: Record<string, unknown>) =>
						result.columns.map((c) => row[c]),
					),
				]
					.map((row) => row.map(cell).join(","))
					.join("\r\n")
			);
		}
		return result;
	});
}
