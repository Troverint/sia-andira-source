import {verifyPosition} from "./positions.ts";
import { applyDuration, checkSeats, checkTerms } from "./terms.ts";
import { historyWarning } from "../../../../../shared/hr-workflows.ts";
import { id, fail, str, type Actor } from "../../core/foundation.ts";
import {
	date,
	cents,
	portion,
	qty,
	reference,
	master,
	type DB,
	type Input,
} from "../purchase/common.ts";
import { writeJournal, lockPeriod } from "../m3/shared.ts";
import { balance, move } from "../production/shared.ts";
import { checkLotDate } from "../production/chronology.ts";
import {
	validateContractDates,
	definition,
	employee,
	fields,
	getRecord,
	fieldworkDay,
	history,
	permit,
} from "./records.ts";

async function checkCutoffs(db: DB, unit: string, start: string, end: string) {
	const [locked] = await db.query(
		"SELECT id FROM attendance_cutoffs WHERE unit_code=? AND closed_at IS NOT NULL AND month_key BETWEEN ? AND ? LIMIT 1",
		[unit, start.slice(0, 7), end.slice(0, 7)],
	);
	if (locked)
		fail(409, "Rentang tanggal bertabrakan dengan cut-off yang sudah ditutup.");
}
async function leaveDays(
	db: DB,
	a: Actor,
	emp: number,
	sub: number,
	from: string,
	to: string,
	paid: boolean,
	ref: string,
) {
	await checkCutoffs(db, a.unit, from, to);
	const start = Date.parse(from),
		last = Date.parse(to);
	if (last - start > 365 * 86400000)
		fail(422, "Rentang cuti melebihi satu tahun.");
	for (const worker of [emp, sub]) {
		const [placement] = await db.query(
			"SELECT id FROM employee_placements WHERE employee_id=? AND starts<=? AND (ends IS NULL OR ends>=?)",
			[worker, from, to],
		);
		if (!placement)
			fail(
				409,
				"Penempatan karyawan atau pengganti belum mencakup seluruh rentang.",
			);
	}
	const [conflict] = await db.query(
		"SELECT id FROM attendance_records WHERE employee_id IN (?,?) AND day BETWEEN ? AND ? AND (employee_id=? OR status<>'present') LIMIT 1",
		[emp, sub, from, to, emp],
	);
	if (conflict)
		fail(409, "Tanggal bertabrakan dengan catatan presensi atau cuti.");
	const [replacement] = await db.query(
		"SELECT id FROM hr_records WHERE kind='leave' AND state='Disetujui' AND unit_code=? AND day<=? AND JSON_VALUE(details,'$.end')>=? AND JSON_VALUE(details,'$.substitute') IN (?,?) LIMIT 1",
		[a.unit, to, from, emp, sub],
	);
	if (replacement) fail(409, "Karyawan sudah dijadwalkan sebagai pengganti.");
	if (paid) {
		const years = new Map<number, number>();
		for (let t = start; t <= last; t += 86400000) {
			const y = new Date(t).getUTCFullYear();
			years.set(y, (years.get(y) ?? 0) + 1);
		}
		for (const [y, n] of years) {
			const result = await db.query(
				"UPDATE leave_entitlements SET days_used=days_used+? WHERE employee_id=? AND benefit_year=? AND days_total-days_used>=?",
				[n, emp, y, n],
			);
			if (!result.affectedRows)
				fail(409, "Kuota cuti berbayar belum tersedia atau tidak mencukupi.");
		}
	}
	for (let time = start; time <= last; time += 86400000) {
		const day = new Date(time).toISOString().slice(0, 10);
		await db.query(
			"INSERT INTO attendance_cutoffs(unit_code,month_key) VALUES(?,?) ON DUPLICATE KEY UPDATE id=id",
			[a.unit, day.slice(0, 7)],
		);
		await db.query(
			"INSERT INTO attendance_records(cutoff_id,employee_id,day,status,overtime,recorded_by,note) SELECT id,?,?,?,0,?,? FROM attendance_cutoffs WHERE unit_code=? AND month_key=?",
			[
				emp,
				day,
				paid ? "paid_leave" : "unpaid_leave",
				a.id,
				ref,
				a.unit,
				day.slice(0, 7),
			],
		);
	}
}
export async function transition(
	db: DB,
	a: Actor,
	key: number,
	action: string,
	b: Input,
) {
	await db.query("SELECT code FROM units WHERE code=? FOR UPDATE", [a.unit]);
	const record = await getRecord(db, a, key),
		flow = definition(record.kind);
	const step = flow.steps.find((s) => s.action === action);
	if (!step) fail(422, "Tindakan tidak tersedia.");
	permit(a, step.permission);
	const day = date(b.day),
		note = str(
			b.actionNote ??
				(step.fields.some((f) => f.key === "note") ? undefined : b.note),
			240,
		),
		
		data =
			typeof record.details === "string"
				? JSON.parse(record.details)
				: record.details;
	if(record.kind==="contract" && ["amend","resubmit","reviseDates"].includes(action)){
 b=applyDuration(b,action==="reviseDates"?data.contractType:b.contractType,action==="reviseDates"?date(b.effectiveDate):record.business_day);
}
if(record.kind==="candidate" && action==="hire" && b.number==null)b={...b,number:"KRY-"+String(key).padStart(6,"0")};
if(record.kind==="candidate" && action==="offer" && b.offeredSalary==null){
 const v=await getRecord(db,a,record.parent_id);
 b={...b,offeredSalary:(typeof v.details==="string"?JSON.parse(v.details):v.details).salary};
}
const extra=fields(step.fields,b);
if (record.kind === "ppe" && action === "issue" && data.event) {
		const [prior] = await db.query(
			"SELECT note,DATE_FORMAT(day,'%Y-%m-%d') day FROM hr_history WHERE record_id=? AND action='issue'",
			[key],
		);
		if (prior?.day !== day || prior.note !== note)
			fail(409, "Bukti barang keluar sudah diposting dengan rincian berbeda.");
		return {
			id: key,
			employeeId: record.employee_id,
			event: data.event,
			state: record.state,
		};
	}
	const [last] = await db.query(
		"SELECT action,DATE_FORMAT(day,'%Y-%m-%d') day,note,details FROM hr_history WHERE record_id=? ORDER BY version DESC LIMIT 1",
		[key],
	);
	if (last?.action === action && (!step.from.includes(record.state)||(action==="consider"&&last.day===day&&last.note===note))) {
		const previous =
			typeof last.details === "string"
				? JSON.parse(last.details)
				: last.details;
		if (
			last.day !== day ||
			last.note !== note ||
			Object.keys(extra).some((k) => previous[k] !== extra[k])
		)
			fail(409, "Tindakan sudah tercatat dengan rincian berbeda.");
		return {
			id: key,
			employeeId: record.employee_id,
			event: data.event ?? null,
			state: record.state,
		};
	}
	if (!step.from.includes(record.state))
		fail(409, "Status dokumen telah berubah.");
	if (
		record.kind === "enrollment" &&
		data.remedials > 0 &&
		["fail", "remedial", "pass"].includes(action) &&
		b.version == null
	)
		fail(409, "Muat ulang percobaan pelatihan yang sedang dinilai.");
	if (
		record.kind === "contract" &&
		["approve", "reviseDates", "resubmit"].includes(action) &&
		b.version == null
	)
		fail(409, "Muat ulang kontrak sebelum melanjutkan.");
	if (
		["withdraw", "amend"].includes(action) &&
		(record.created_by !== a.id || b.version == null)
	)
		fail(
			403,
			"Hanya penyusun yang dapat mengubah pengajuan. Buka kembali detail versi terbaru dengan akun pembuat.",
		);
	if (b.version != null && id(b.version) !== record.version)
		fail(
			409,
			"Dokumen sudah berubah. Tetap di akun ini, muat ulang halaman dan periksa Riwayat dokumen sebelum melanjutkan.",
		);
	if (day < last.day) fail(422, historyWarning(day, last.day));
	if (
		["approve", "archive", "reject","consider"].includes(action) &&
		record.created_by === a.id &&
		step.permission !== flow.create
	)
		fail(403, "Peninjau harus berbeda dari penyusun.");
	let emp = record.employee_id,
		state = step.to;
	if(record.kind==="candidate"){
 const decision=["acceptPay","counterPay","declinePay"].includes(action);
 if((decision||["negotiate","waitPay"].includes(action)||data.requestedSalary)&&b.version==null)
  fail(409,"Muat ulang Pelamar lalu periksa nominal dan versi penawaran terbaru.");
 if(decision&&(record.created_by===a.id||data.requestedBy===a.id||a.role!=="manajer"))
  fail(403,"Manajemen harus meninjau permintaan yang dibuat oleh petugas HRD lain.");
 if(action==="negotiate"){
  if(cents(extra.requestedSalary)<=cents(data.offeredSalary)||cents(extra.requestedSalary)>99999999999999n)
   fail(422,"HRD perlu mengisi permintaan di atas penawaran saat ini, maksimal Rp999.999.999.999,99. Jika sesuai, pilih Terima sebagai karyawan.");
  extra.requestedBy=a.id;
  delete data.counterSalary;
 }
 if(decision){
  if(action==="counterPay"&&(cents(extra.counterSalary)<=cents(data.offeredSalary)||cents(extra.counterSalary)>=cents(data.requestedSalary)))
   fail(422,"Manajemen perlu memilih nominal di antara penawaran dan permintaan. Untuk nilai yang sama, pilih Setujui atau Tolak kenaikan.");
  extra.offeredSalary=action==="acceptPay"?data.requestedSalary:action==="counterPay"?extra.counterSalary:data.offeredSalary;
 }
 if(action==="hire")extra.agreedSalary=data.offeredSalary;
}
if (record.kind === "candidate" && ["offer","negotiate","acceptPay","counterPay","hire"].includes(action)) {
		const vacancy = await getRecord(db, a, record.parent_id);
		if (vacancy.kind !== "vacancy" || vacancy.state !== "Disetujui")
			fail(409, "Lowongan sudah ditutup.");
		const approved=await checkSeats(db,vacancy);
 if(action==="offer" && cents(extra.offeredSalary)!==cents(approved.salary))fail(409,"Gaji penawaran harus sesuai lowongan yang disetujui. HRD perlu membuka ulang data pelamar.");
	}
	if (
		record.kind === "fieldwork" &&
		(action === "resubmit" || action === "amend" || action === "approve")
	) {
		const cutoffId = await fieldworkDay(
			db,
			a,
			emp,
			record.business_day,
			action === "resubmit" || action === "amend" ? extra : data,
		);
		if (action === "approve") {
			const [prior] = await db.query(
				"SELECT status,overtime FROM attendance_records WHERE employee_id=? AND day=? FOR UPDATE",
				[emp, record.business_day],
			);
			if (
				prior &&
				(prior.status !== "present" || prior.overtime !== data.overtime)
			)
				fail(
					409,
					"Presensi atau lembur berbeda. Cocokkan dengan catatan lapangan sebelum menyetujui.",
				);
			if (!prior)
				await db.query(
					"INSERT INTO attendance_records(cutoff_id,employee_id,day,status,overtime,recorded_by,note) VALUES(?,?,?,'present',?,?,?)",
					[
						cutoffId,
						emp,
						record.business_day,
						data.overtime,
						a.id,
						record.reference,
					],
				);
		}
	}
	if (record.kind === "contract" && action === "reviseDates") {
await employee(db,a,emp);
		if (data.contractType === "PKWT" && !extra.end)
			fail(422, "Isi tanggal akhir PKWT.");
		await validateContractDates(
			db,
			a.unit,
			String(extra.effectiveDate),
			extra.end as string | null,
		);
		if (
			record.business_day === extra.effectiveDate &&
			(data.end ?? null) === extra.end
		)
			fail(422, "Tanggal belum berubah.");
		extra.previousStart = record.business_day;
		extra.previousEnd = data.end ?? null;
		await db.query("UPDATE hr_records SET day=? WHERE id=?", [
			extra.effectiveDate,
			key,
		]);
		data.end = extra.end;
	}
	if (action === "resubmit" || action === "amend") {
		if (record.kind === "performance") {
			const [duplicate] = await db.query(
				"SELECT id FROM hr_records WHERE unit_code=? AND kind='performance' AND state<>'Dibatalkan' AND employee_id=? AND title=? AND id<>? LIMIT 1",
				[a.unit, emp, extra.title, key],
			);
			if (duplicate)
				fail(409, "Penilaian karyawan untuk periode tersebut sudah tercatat.");
		}
		if (extra.end && String(extra.end) < record.business_day)
			fail(422, "Akhir periode mendahului awal.");
		if (record.kind === "contract") {
			await validateContractDates(
				db,
				a.unit,
				record.business_day,
				extra.end as string | null,
			);
			await checkTerms(db,a,emp,{...extra,positionId:data.positionId});
await master(db, a, extra.centerId, "cost_center");
			if (extra.contractType === "PKWT" && !extra.end)
				fail(422, "Isi akhir PKWT.");
		}
		if (record.kind === "leave") {
			if (Number(extra.substitute) === emp) fail(422, "Pilih pengganti lain.");
			await employee(db, a, extra.substitute);
		}
		if (record.kind === "identity")
			data.previous = (await employee(db, a, emp)).name;
		if (extra.title) record.title = String(extra.title);
	}
	if(record.kind==="vacancy" && extra.title){await db.query("SELECT code FROM units WHERE code=? FOR UPDATE",[a.unit]);await verifyPosition(db,a.unit,extra);}
if(record.kind==="candidate" && action==="deactivate"){
 if(!emp || b.version==null)fail(409,"HRD perlu membuka ulang pelamar yang diterima.");
 const [open]=await db.query("SELECT id FROM employee_placements WHERE employee_id=? AND (ends IS NULL OR ends>=?) LIMIT 1",[emp,day]);
 const [pending]=await db.query("SELECT id FROM hr_records WHERE employee_id=? AND ((kind='contract' AND state IN ('Diajukan','Dikembalikan')) OR (kind='bpjs' AND state='Aktif')) LIMIT 1",[emp]);
 if(open||pending)fail(409,"Masih ada penempatan, pengajuan kontrak atau BPJS. HRGA perlu memeriksa Kontrak kerja dan Kepesertaan BPJS. HRD dapat menonaktifkan setelah masa kerja berakhir.");
 extra.inactiveFrom=day;
}
if (record.kind === "candidate" && action === "hire") {
 if(reference(extra.number).length>32)fail(422,"Nomor karyawan terlalu panjang.");
 const hired = await db.query(
			"INSERT INTO employees(unit_code,number,name) VALUES(?,?,?)",
			[a.unit, reference(extra.number), record.title],
		);
		emp = Number(hired.insertId);
	}
	if (record.kind === "contract" && action === "approve") {
		await employee(db, a, emp);
await checkTerms(db,a,emp,{...data,title:record.title});
		await validateContractDates(
			db,
			a.unit,
			record.business_day,
			data.end ?? "9999-12-31",
		);
		const [overlap] = await db.query(
			"SELECT id FROM employee_placements WHERE employee_id=? AND starts<=? AND (ends IS NULL OR ends>=?)",
			[emp, data.end ?? "9999-12-31", record.business_day],
		);
		if (overlap)
			fail(
				409,
				"Penempatan pada rentang ini sudah ada. HRD perlu memeriksa Karyawan dan penempatan. Jika tanggal kontrak salah, minta HRGA membuka Kontrak kerja dan memilih Revisi tanggal kontrak pada nomor yang sama.",
			);
		const placement = await db.query(
			"INSERT INTO employee_placements(employee_id,starts,ends,job_title,center_id,monthly_salary) VALUES(?,?,?,?,?,?)",
			[
				emp,
				record.business_day,
				data.end,
				record.title,
				data.centerId,
				data.salary,
			],
		);
		data.placementId = Number(placement.insertId);
	}
	if (record.kind === "contract" && action === "end") {
		if (day < record.business_day)
			fail(
				422,
				"HRD perlu memilih tanggal akhir pada atau setelah tanggal efektif kontrak.",
			);
		if (data.end && day > data.end)
			fail(422, "Tanggal melewati akhir kontrak.");
		await checkCutoffs(db, a.unit, day, data.end ?? "9999-12-31");
		const [future] = await db.query(
			"SELECT id FROM attendance_records WHERE employee_id=? AND day>? AND day<=? LIMIT 1",
			[emp, day, data.end ?? "9999-12-31"],
		);
		if (future) fail(409, "Ada presensi setelah tanggal akhir.");
		await db.query("UPDATE employee_placements SET ends=? WHERE id=?", [
			day,
			data.placementId,
		]);
		data.end = day;
	}
	if (record.kind === "identity" && action === "approve") {
		const before = await employee(db, a, emp);
		if (before.name !== data.previous) fail(409, "Identitas telah diperbarui.");
		await db.query("UPDATE employees SET name=? WHERE id=?", [
			record.title,
			emp,
		]);
	}
	if (record.kind === "bpjs" && action === "end") data.ended = day;
	if (record.kind === "leave" && action === "approve")
		await leaveDays(
			db,
			a,
			emp,
			data.substitute,
			record.business_day,
			data.end,
			data.pay === "Berbayar",
			record.reference,
		);
	if (record.kind === "enrollment") {
		if (action === "remedial") data.remedials = (data.remedials ?? 0) + 1;
		if (action === "fail" && data.remedials === 2) state = "Eskalasi HRD";
		if (action === "pass") {
			if (String(extra.expiry) < day)
				fail(422, "Masa berlaku sertifikat mendahului kelulusan.");
			const [existing] = await db.query(
				"SELECT id FROM hr_records WHERE unit_code=? AND kind='enrollment' AND JSON_VALUE(details,'$.certificate')=?",
				[a.unit, extra.certificate],
			);
			if (existing) fail(409, "Nomor sertifikat sudah digunakan.");
		}
	}
	if (record.kind === "ppe" && action === "issue") {
		await lockPeriod(db, day);
		await checkLotDate(db, data.itemId, data.locationId, data.lot, day);
		const held = await balance(db, data.itemId, data.locationId, data.lot),
			q = qty(String(data.quantity));
		if (q > held.qty) fail(409, "Saldo lot APD tidak mencukupi.");
		if (held.value < 0n)
			fail(409, "Nilai persediaan APD perlu direkonsiliasi.");
		const cost = portion(held.value, q, held.qty),
			posted = await db.query(
				"INSERT INTO posting_events(hr_issue_id) VALUES(?)",
				[key],
			);
		data.event = Number(posted.insertId);
		await move(
			db,
			data.event,
			1,
			data.itemId,
			data.locationId,
			data.lot,
			-q,
			-cost,
		);
		if (cost)
			await writeJournal(
				db,
				a.unit,
				data.event,
				day,
				new Map([
					["5204", cost],
					["1101", -cost],
				]),
			);
	}
	if (action !== "reviseDates") Object.assign(data, extra);
	await db.query(
		"UPDATE hr_records SET title=?,state=?,employee_id=?,details=?,version=version+1 WHERE id=?",
		[record.title, state, emp, JSON.stringify(data), key],
	);
	await history(
		db,
		a,
		key,
		record.version + 1,
		action,
		state,
		day,
		note,
		extra,
	);
	return { id: key, employeeId: emp, state, event: data.event ?? null };
}
