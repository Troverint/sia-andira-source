import { postedAllocations } from "../m3/payroll-read-model.ts";
import { checkBatchDate } from "./chronology.ts";
import { createHash } from "node:crypto";
import { fail, str, type Actor } from "../../core/foundation.ts";
import {
	cents,
	decimal,
	qty,
	reference,
	type DB,
	type Input,
} from "../purchase/common.ts";
import { lockPeriod } from "../m3/shared.ts";
export async function code(db: DB, a: Actor, kind: string, name: string) {
	const [m] = await db.query(
		"SELECT id FROM master_records WHERE kind=? AND code=? AND unit_code=? AND active=1 LOCK IN SHARE MODE",
		[kind, name, a.unit],
	);
	if (!m) fail(422, `Master belum tersedia: ${name}`);
	return Number(m.id);
}
export async function batch(db: DB, a: Actor, id: number) {
	const [r] = await db.query(
		"SELECT b.*,DATE_FORMAT(b.day,'%Y-%m-%d') business_day,p.reference,p.unit_code FROM production_batches b JOIN payroll_batches p ON p.id=b.id WHERE b.id=? AND p.unit_code=? FOR UPDATE",
		[id, a.unit],
	);
	if (!r) fail(404, "Batch tidak ditemukan.");
	return r;
}
export function signed(s: string) {
	return s.startsWith("-") ? -cents(s.slice(1), true) : cents(s, true);
}
export async function balance(db: DB, item: number, loc: number, lot: string) {
	const [r] = await db.query(
		"SELECT qty,amount FROM stock_balances WHERE item_id=? AND location_id=? AND lot=? FOR UPDATE",
		[item, loc, lot],
	);
	return { qty: qty(r?.qty ?? "0", true), value: signed(r?.amount ?? "0") };
}
export async function move(
	db: DB,
	event: number,
	line: number,
	item: number,
	loc: number,
	lot: string,
	q: bigint,
	v: bigint,
	pooled = false,
) {
	if (!q && !v) return;
	const prior = await balance(db, item, loc, lot);
	if (prior.qty + q < 0n || (!pooled && prior.value + v < 0n))
		fail(409, "Saldo lot tidak mencukupi.");
	// Assign the actual signed delta only after locking the unique balance row.
	if (q < 0n || (q === 0n && v < 0n))
		await db.query(
			"UPDATE stock_balances SET qty=qty+?,amount=amount+? WHERE item_id=? AND location_id=? AND lot=?",
			[decimal(q, 3), decimal(v), item, loc, lot],
		);
	else
		await db.query(
			"INSERT INTO stock_balances VALUES(?,?,?,?,?) ON DUPLICATE KEY UPDATE qty=qty+VALUES(qty),amount=amount+VALUES(amount)",
			[item, loc, lot, decimal(q, 3), decimal(v)],
		);
	await db.query(
		"INSERT INTO stock_movements(event_id,line_no,item_id,location_id,lot,qty,amount) VALUES(?,?,?,?,?,?,?)",
		[event, line, item, loc, lot, decimal(q, 3), decimal(v)],
	);
}
export async function action(
	db: DB,
	a: Actor,
	kind: string,
	b: Input,
	day: string,
	fields: {
		batch?: number;
		output?: number;
		inspection?: number;
		q?: bigint;
		value?: bigint;
	},
	fn: (action: number, event: number) => Promise<void>,
) {
	const ref = reference(b.reference),
		hash = createHash("sha256")
			.update(JSON.stringify([kind, b]))
			.digest("hex");
	// Lock the owning unit to serialize same-source retries even when the reference row does not exist yet.
	await db.query("SELECT code FROM units WHERE code=? FOR UPDATE", [a.unit]);
	const [old] = await db.query(
		"SELECT x.id,x.payload_hash,e.id event FROM production_actions x JOIN posting_events e ON e.production_id=x.id WHERE x.unit_code=? AND x.reference=?",
		[a.unit, ref],
	);
	if (old) {
		if (old.payload_hash !== hash)
			fail(409, "Referensi sudah digunakan untuk isi lain.");
		return { id: old.id, event: old.event };
	}
	await lockPeriod(db, day);
	if (fields.batch) await checkBatchDate(db, fields.batch, day);
	const x = await db.query(
		"INSERT INTO production_actions(unit_code,reference,payload_hash,kind,day,actor_id,batch_id,output_id,inspection_id,quantity,amount,note,details) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)",
		[
			a.unit,
			ref,
			hash,
			kind,
			day,
			a.id,
			fields.batch ?? null,
			fields.output ?? null,
			fields.inspection ?? null,
			decimal(fields.q ?? 0n, 3),
			decimal(fields.value ?? 0n),
			str(b.note ?? kind, 200),
			JSON.stringify(b),
		],
	);
	const event = await db.query(
		"INSERT INTO posting_events(production_id) VALUES(?)",
		[x.insertId],
	);
	await fn(Number(x.insertId), Number(event.insertId));
	return { id: Number(x.insertId), event: Number(event.insertId) };
}
export const quarantineLot = (out: number) => `M4-Q-${out}`;
export const dispositionLot = (action: number) => `M4-D-${action}`;
export async function payroll(db: DB, batchId: number, day: string) {
	const [r] = await db.query(
		`SELECT COALESCE(SUM(a.amount),0) total FROM ${postedAllocations} a WHERE a.batch_id=? AND a.posting_date<=?`,
		[batchId, day],
	);
	return cents(r.total, true);
}
