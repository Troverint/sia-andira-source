import {assertActive} from "../hr/terms.ts";
import type { Pool } from "mariadb";
import { audit, body, fail, id, str } from "../../core/foundation.ts";
import {
	cents,
	date,
	decimal,
	master,
	qty,
	reference,
} from "../purchase/common.ts";
import { key, scoped, type App } from "./shared.ts";
export function hrRoutes(app: App, pool: Pool) {
	const run = scoped(pool);
	app.get("/hr", (req) =>
		run(req, "hr.read", async (db, a) => {
			const employees = await db.query(
				"SELECT e.id,e.name,e.number,CASE WHEN EXISTS(SELECT 1 FROM hr_records c WHERE c.kind='candidate' AND c.employee_id=e.id AND c.state='Nonaktif') THEN 'Nonaktif' ELSE 'Aktif' END employment_status,p.job_title,p.starts,p.ends,p.center_id,p.monthly_salary FROM employees e LEFT JOIN employee_placements p ON p.employee_id=e.id WHERE e.unit_code=? ORDER BY e.number,p.starts DESC",
				[a.unit],
			);
			const cutoffs = await db.query(
				"SELECT id,month_key,closed_at FROM attendance_cutoffs WHERE unit_code=? ORDER BY month_key DESC",
				[a.unit],
			);
			const attendance = await db.query(
				"SELECT r.id,r.employee_id,e.name,DATE_FORMAT(r.day,'%Y-%m-%d') day,r.status,r.overtime,r.note FROM attendance_records r JOIN employees e ON e.id=r.employee_id WHERE e.unit_code=? ORDER BY r.day DESC,r.id DESC LIMIT 500",
				[a.unit],
			);
			return { employees, cutoffs, attendance };
		}),
	);
	app.post("/hr/employees", (req) =>
		run(req, "hr.write", async (db, a) => {
			const b = body(req),
				number = reference(b.number),
				name = str(b.name);
			if (number.length > 32) fail(422, "Nomor karyawan maksimal 32 karakter.");
			const x = await db.query(
				"INSERT INTO employees(unit_code,number,name) VALUES(?,?,?)",
				[a.unit, number, name],
			);
			await audit(db, a, "hr.employee", number);
			return { id: Number(x.insertId) };
		}),
	);
	app.post("/hr/employees/:id/placements", (req) =>
		run(req, "hr.write", async (db, a) => {
			const b = body(req),
				employee = key(req),
				start = date(b.starts),
				end = b.ends ? date(b.ends) : null,
				center = await master(db, a, b.centerId, "cost_center"),
				title = str(b.title, 100),
				salary = decimal(cents(b.salary));
			await db.query("SELECT code FROM units WHERE code=? FOR UPDATE", [
				a.unit,
			]);
			const [e] = await db.query(
				"SELECT id FROM employees WHERE id=? AND unit_code=? FOR UPDATE",
				[employee, a.unit],
			);
			if (!e) fail(404, "Karyawan tidak ditemukan.");
 await assertActive(db,a,employee);
 const [hire]=await db.query("SELECT id FROM hr_records WHERE employee_id=? AND kind='candidate' LIMIT 1",[employee]);
 if(hire) fail(409,"Karyawan hasil rekrutmen harus melalui HRGA → Kontrak kerja dan persetujuan HRD.");
			if (end && end < start)
				fail(422, "Tanggal akhir penempatan mendahului awal.");
			const [locked] = await db.query(
				"SELECT id FROM attendance_cutoffs WHERE unit_code=? AND closed_at IS NOT NULL AND month_key BETWEEN ? AND ? LIMIT 1",
				[a.unit, start.slice(0, 7), end?.slice(0, 7) ?? "9999-12"],
			);
			if (locked)
				fail(409, "Penempatan bertabrakan dengan bulan yang sudah cut-off.");
			const [overlap] = await db.query(
				"SELECT id FROM employee_placements WHERE employee_id=? AND (ends IS NULL OR ends>=?) AND starts<=COALESCE(?,'9999-12-31') LIMIT 1",
				[employee, start, end],
			);
			if (overlap) fail(409, "Rentang penempatan tumpang tindih.");
			const r = await db.query(
				"INSERT INTO employee_placements(employee_id,starts,ends,job_title,center_id,monthly_salary) VALUES(?,?,?,?,?,?)",
				[employee, start, end, title, center.id, salary],
			);
			await audit(db, a, "hr.placement", String(employee));
			return { id: Number(r.insertId) };
		}),
	);
	app.post("/hr/attendance", (req) =>
		run(req, "hr.write", async (db, a) => {
			const b = body(req),
				day = date(b.day),
				employee = id(b.employeeId),
				status = str(b.status),
				overtime = qty(b.overtime ?? "0", true);
			await db.query("SELECT code FROM units WHERE code=? FOR UPDATE", [
				a.unit,
			]);
			await assertActive(db,a,employee);
if (
				!["present", "paid_leave", "unpaid_leave"].includes(status) ||
				overtime > 24000n ||
				(status !== "present" && overtime > 0n)
			)
				fail(422, "Status presensi atau jam lembur tidak sah.");
			await db.query(
				"INSERT INTO attendance_cutoffs(unit_code,month_key) VALUES(?,?) ON DUPLICATE KEY UPDATE id=id",
				[a.unit, day.slice(0, 7)],
			);
			const [cutoff] = await db.query(
				"SELECT id,closed_at FROM attendance_cutoffs WHERE unit_code=? AND month_key=? FOR UPDATE",
				[a.unit, day.slice(0, 7)],
			);
			if (cutoff.closed_at) fail(409, "Presensi periode ini sudah dikunci.");
			const [active] = await db.query(
				"SELECT p.id FROM employee_placements p JOIN employees e ON e.id=p.employee_id WHERE e.id=? AND e.unit_code=? AND starts<=? AND (ends IS NULL OR ends>=?)",
				[employee, a.unit, day, day],
			);
			if (!active) fail(422, "Penempatan karyawan belum berlaku.");
			const [field] = await db.query(
				"SELECT id FROM hr_records WHERE employee_id=? AND day=? AND kind='fieldwork' AND state='Disetujui'",
				[employee, day],
			);
			if (field)
				fail(409, "Presensi telah divalidasi melalui catatan lapangan.");
			const [approvedLeave] = await db.query(
				"SELECT id FROM hr_records WHERE kind='leave' AND state='Disetujui' AND employee_id=? AND day<=? AND JSON_VALUE(details,'$.end')>=? LIMIT 1",
				[employee, day, day],
			);
			if (approvedLeave)
				fail(409, "Tanggal ini telah terikat pada cuti yang disetujui.");
			await db.query(
				"INSERT INTO attendance_records(cutoff_id,employee_id,day,status,overtime,recorded_by,note) VALUES(?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE status=VALUES(status),overtime=VALUES(overtime),recorded_by=VALUES(recorded_by),note=VALUES(note)",
				[
					cutoff.id,
					employee,
					day,
					status,
					decimal(overtime, 3),
					a.id,
					str(b.note, 200),
				],
			);
			await audit(db, a, "hr.attendance", `${employee} ${day} ${status}`);
			return { ok: true };
		}),
	);
	app.post("/hr/cutoffs/:id/close", (req) =>
		run(req, "hr.validate", async (db, a) => {
			await db.query("SELECT code FROM units WHERE code=? FOR UPDATE", [
				a.unit,
			]);
			const [cutoff] = await db.query(
				"SELECT id,month_key,closed_at FROM attendance_cutoffs WHERE unit_code=? AND id=? FOR UPDATE",
				[a.unit, key(req)],
			);
			if (!cutoff) fail(404, "Cut-off tidak ditemukan.");
			if (cutoff.closed_at) return { ok: true };
			const [pending] = await db.query(
				"SELECT id FROM hr_records WHERE unit_code=? AND day>=CONCAT(?,'-01') AND day<DATE_ADD(CONCAT(?,'-01'), INTERVAL 1 MONTH) AND kind='fieldwork' AND state IN ('Diajukan','Dikembalikan') LIMIT 1",
				[a.unit, cutoff.month_key, cutoff.month_key],
			);
			if (pending)
				fail(409, "Masih ada catatan lapangan yang belum divalidasi.");
			const [unrecorded] = await db.query(
				`SELECT e.id FROM employees e JOIN employee_placements p ON p.employee_id=e.id
   WHERE e.unit_code=? AND p.starts<LAST_DAY(CONCAT(?,'-01'))+INTERVAL 1 DAY AND (p.ends IS NULL OR p.ends>=CONCAT(?,'-01'))
   AND NOT EXISTS(SELECT 1 FROM attendance_records r WHERE r.employee_id=e.id AND r.cutoff_id=?) LIMIT 1`,
				[a.unit, cutoff.month_key, cutoff.month_key, cutoff.id],
			);
			if (unrecorded)
				fail(409, "Masih ada karyawan periode ini tanpa catatan presensi.");
			await db.query(
				"UPDATE attendance_cutoffs SET closed_by=?,closed_at=UTC_TIMESTAMP(6) WHERE id=?",
				[a.id, cutoff.id],
			);
			await audit(
				db,
				a,
				"hr.cutoff",
				`${cutoff.month_key} ${str(body(req).note, 120)}`,
			);
			return { ok: true };
		}),
	);
}
