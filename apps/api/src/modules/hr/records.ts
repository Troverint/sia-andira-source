import {verifyPosition} from "./positions.ts";
import { applyDuration, assertActive, checkSeats, checkTerms } from "./terms.ts";
import { createHash } from "node:crypto";
import type { Actor } from "../../core/foundation.ts";
import { audit, fail, id, str } from "../../core/foundation.ts";
import {
	cents,
	qty,
	date,
	decimal,
	reference,
	master,
	type DB,
	type Input,
} from "../purchase/common.ts";
import {
	contractWarning,
	workflows,
	canRead,
	type FieldSpec,
} from "../../../../../shared/hr-workflows.ts";
export function definition(kind: string) {
	if (!Object.hasOwn(workflows, kind))
		fail(404, "Jenis dokumen tidak dikenal.");
	return workflows[kind];
}
export function permit(a: Actor, permission: string) {
	if (!a.permissions.includes(permission))
		fail(403, "Peran ini tidak memiliki izin.");
}
export function fields(spec: FieldSpec[], b: Input): Input {
	const out: Input = {};
	for (const f of spec) {
		const v = b[f.key];
		switch (f.type) {
			case "quantity":
			case "hours": {
				const n = qty(v, true);
				if (f.type === "hours" && n > 24000n)
					fail(422, "Lembur maksimal 24 jam.");
				out[f.key] = decimal(n, 3);
				break;
			}
			case "batchRef":
				out[f.key] = v == null || v === "" ? null : reference(v);
				break;
			case "optionalDate":
				out[f.key] = v ? date(v) : null;
				break;
			case "date":
				out[f.key] = date(v);
				break;
			case "employee":
			case "center":
			case "item":
			case "location":
			case "vacancy":
			case "course":
			case "integer":
				out[f.key] = id(v);
				break;
			case "amount":
				out[f.key] = decimal(cents(v));
				break;
			case "score": {
				const n = Number(v);
				if (
					v == null ||
					String(v).trim() === "" ||
					!Number.isFinite(n) ||
					n < 0 ||
					n > 100
				)
					fail(422, "Nilai harus antara 0 dan 100.");
				out[f.key] = n;
				break;
			}
			case "choice":
				if (!f.options?.includes(String(v))) fail(422, "Pilihan tidak sesuai.");
				out[f.key] = v;
				break;
			default:
				out[f.key] = str(
					v,
					f.key === "number"
						? 32
						: f.key === "lot"
							? 60
							: f.type === "note"
								? 240
								: 120,
				);
		}
	}
	return out;
}
export async function employee(db: DB, a: Actor, key: unknown) {
	const [r] = await db.query(
		"SELECT id,number,name FROM karyawan WHERE id=? AND unit_code=? FOR UPDATE",
		[id(key), a.unit],
	);
	if (!r) fail(404, "Karyawan tidak ditemukan di unit ini.");
await assertActive(db,a,key);
	return r;
}
export async function closedMonths(db: DB, unit: string) {
	const rows = await db.query(
		"SELECT month_key FROM batas_presensi WHERE unit_code=? AND closed_at IS NOT NULL ORDER BY month_key",
		[unit],
	);
	return rows.map((r: { month_key: string }) => r.month_key);
}
export async function validateContractDates(
	db: DB,
	unit: string,
	start: string,
	end: string | null,
) {
	const warning = contractWarning(await closedMonths(db, unit), start, end);
	if (warning) fail(409, warning);
}
export async function getRecord(db: DB, a: Actor, key: unknown) {
	const [r] = await db.query(
		"SELECT r.*,DATE_FORMAT(r.day,'%Y-%m-%d') business_day,e.name employee FROM dokumen_sdm r LEFT JOIN karyawan e ON e.id=r.employee_id WHERE r.id=? AND r.unit_code=? FOR UPDATE",
		[id(key), a.unit],
	);
	if (!r) fail(404, "Dokumen tidak ditemukan di unit ini.");
	if (!canRead(definition(r.kind), a.permissions))
		fail(403, "Dokumen dibatasi menurut peran.");
	return r;
}
export async function history(
	db: DB,
	a: Actor,
	key: number,
	version: number,
	action: string,
	state: string,
	day: string,
	note: string,
	data: Input,
) {
	await db.query(
		"INSERT INTO riwayat_sdm(record_id,version,action,state,day,actor_id,actor_role,note,details) VALUES(?,?,?,?,?,?,?,?,?)",
		[
			key,
			version,
			action,
			state,
			day,
			a.id,
			a.role,
			note,
			JSON.stringify(data),
		],
	);
	await audit(db, a, `hr.${action}`, `${String(key)} v${version}`);
}
export async function fieldworkDay(
	db: DB,
	a: Actor,
	emp: unknown,
	day: string,
	data: Input,
) {
	const [placement] = await db.query(
		"SELECT id FROM penempatan_karyawan WHERE employee_id=? AND starts<=? AND (ends IS NULL OR ends>=?)",
		[emp, day, day],
	);
	if (!placement) fail(409, "Penempatan belum mencakup tanggal kerja.");
	if (data.batchRef) {
		const [batch] = await db.query(
			"SELECT p.id FROM batch_biaya_tenaga_kerja p JOIN batch_produksi b ON b.id=p.id WHERE p.unit_code=? AND p.reference=?",
			[a.unit, data.batchRef],
		);
		if (!batch) fail(422, "Batch produksi tidak ditemukan di unit ini.");
	}
	await db.query(
		"INSERT INTO batas_presensi(unit_code,month_key) VALUES(?,?) ON DUPLICATE KEY UPDATE id=id",
		[a.unit, day.slice(0, 7)],
	);
	const [cutoff] = await db.query(
		"SELECT id,closed_at FROM batas_presensi WHERE unit_code=? AND month_key=? FOR UPDATE",
		[a.unit, day.slice(0, 7)],
	);
	if (cutoff.closed_at) fail(409, "Bulan catatan lapangan sudah ditutup.");
	return cutoff.id;
}
export async function createRecord(db: DB, a: Actor, kind: string, b: Input) {
	const flow = definition(kind);
	permit(a, flow.create);
	const day = date(b.day),
		ref = reference(b.reference),
		data = fields(flow.fields, kind==="contract" ? applyDuration(b,b.contractType,day) : b);
if(kind==="vacancy")str(data.title,100);if(kind==="contract"&&b.positionId)data.positionId=id(b.positionId);
	const hash = createHash("sha256")
		.update(JSON.stringify([day, data]))
		.digest("hex");
	await db.query("SELECT code FROM unit_kerja WHERE code=? FOR UPDATE", [a.unit]);
	const [old] = await db.query(
		"SELECT id,request_hash FROM dokumen_sdm WHERE unit_code=? AND kind=? AND reference=?",
		[a.unit, kind, ref],
	);
	if (old) {
		if (hash !== old.request_hash)
			fail(409, "Referensi sudah dipakai dengan rincian berbeda.");
		return { id: old.id };
	}
	if(kind==="vacancy")await verifyPosition(db,a.unit,data);
 let title = String(data.title ?? flow.label),
		state = flow.initial;
	if (data.employeeId) await employee(db, a, data.employeeId);
	if (data.parentId) {
		const p = await getRecord(db, a, data.parentId);
		if (
			kind === "candidate"
				? p.kind !== "vacancy" || p.state !== "Disetujui"
				: p.kind !== "course"
		)
			fail(409, "Dokumen induk belum sesuai.");
		if(kind==="candidate"){
 await checkSeats(db,p);
 const [approval]=await db.query("SELECT DATE_FORMAT(day,'%Y-%m-%d') day FROM riwayat_sdm WHERE record_id=? AND action='approve' ORDER BY version DESC LIMIT 1",[p.id]);
 if(approval && day<approval.day) fail(422,"HRD perlu memilih tanggal pelamar pada atau setelah persetujuan lowongan ("+approval.day+").");
 }
if (day < p.business_day) fail(422, "Tanggal mendahului dokumen induk.");
		if (kind === "enrollment") {
			const [dup] = await db.query(
				"SELECT id FROM dokumen_sdm WHERE parent_id=? AND employee_id=? AND kind='enrollment'",
				[p.id, data.employeeId],
			);
			if (dup) fail(409, "Peserta sudah terdaftar.");
			title = p.title;
		}
	}
	if (
		(data.end && String(data.end) < day) ||
		(data.next && String(data.next) < day)
	)
		fail(422, "Tanggal akhir mendahului tanggal mulai.");
	if (
		kind === "performance" &&
		(
			await db.query(
				"SELECT id FROM dokumen_sdm WHERE kind='performance' AND state<>'Dibatalkan' AND unit_code=? AND title=? AND employee_id=? LIMIT 1",
				[a.unit, title, data.employeeId],
			)
		).length
	)
		fail(409, "Penilaian karyawan untuk periode tersebut sudah tercatat.");
	if (kind === "fieldwork") {
		await fieldworkDay(db, a, data.employeeId, day, data);
		const [used] = await db.query(
			"SELECT id FROM dokumen_sdm WHERE unit_code=? AND employee_id=? AND day=? AND kind='fieldwork' AND state<>'Dibatalkan'",
			[a.unit, data.employeeId, day],
		);
		if (used)
			fail(
				409,
				"Catatan harian karyawan sudah tersedia. Gunakan dokumen asal.",
			);
	}
	if (kind === "identity") {
		const e = await employee(db, a, data.employeeId);
		data.previous = e.name;
	}
	if (kind === "contract") {
		await checkTerms(db,a,id(data.employeeId),data);
await validateContractDates(db, a.unit, day, data.end as string | null);
		await master(db, a, data.centerId, "cost_center");
		if (data.contractType === "PKWT" && !data.end)
			fail(422, "Isi tanggal akhir PKWT.");
	}
	if (kind === "leave") {
		if (data.employeeId === data.substitute)
			fail(422, "Pengganti harus karyawan lain.");
		await employee(db, a, data.substitute);
	}
	if (kind === "medical" && data.fitness === "Tindak lanjut")
		state = "Tindak lanjut";
	if (kind === "bpjs") {
		const [dup] = await db.query(
			"SELECT id FROM dokumen_sdm WHERE unit_code=? AND kind='bpjs' AND JSON_VALUE(details,'$.program')=? AND (title=? OR employee_id=?) AND (state='Aktif' OR JSON_VALUE(details,'$.ended')>=?) LIMIT 1",
			[a.unit, data.program, title, data.employeeId, day],
		);
		if (dup) fail(409, "Periode kepesertaan BPJS beririsan.");
	}
	if (kind === "ppe") {
		const item = await master(db, a, data.itemId, "item"),
			loc = await master(db, a, data.locationId, "location");
		if (
			!(
				await db.query("SELECT item_id FROM daftar_apd WHERE item_id=?", [
					item.id,
				])
			).length ||
			["TRANSIT", "KAR", "RET-Q", "ULANG"].includes(loc.code)
		)
			fail(422, "Pilih barang APD dan gudang operasional.");
		title = item.code;
	}
	const result = await db.query(
		"INSERT INTO dokumen_sdm(unit_code,kind,reference,day,employee_id,parent_id,title,state,details,request_hash,created_by) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
		[
			a.unit,
			kind,
			ref,
			day,
			data.employeeId ?? null,
			data.parentId ?? null,
			title,
			state,
			JSON.stringify(data),
			hash,
			a.id,
		],
	);
	const recordId = Number(result.insertId);
	await history(db, a, recordId, 1, "create", state, day, "", data);
	return { id: recordId };
}
