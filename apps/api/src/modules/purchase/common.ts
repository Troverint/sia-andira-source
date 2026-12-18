import type { PoolConnection } from "mariadb";
import { fail, id, str, type Actor } from "../../core/foundation.ts";
export type DB = PoolConnection;
export type Input = Record<string, unknown>;
export const kinds = {
	requests: "PR",
	rfqs: "RFQ",
	quotes: "QUOTE",
	orders: "PO",
	receipts: "BPB",
	invoices: "INV",
	returns: "RET",
} as const;
export type Kind = (typeof kinds)[keyof typeof kinds];
export const permission: Record<Kind, string> = {
	PR: "write",
	RFQ: "buy",
	QUOTE: "buy",
	PO: "buy",
	BPB: "write",
	INV: "post",
	RET: "write",
};
export function scaled(value: unknown, places: number, zero = false): bigint {
	// D1 aggregates may return numbers even when their source is DECIMAL.
	if (typeof value === "number" && Number.isSafeInteger(value * 10 ** places))
		value = String(value);
	if (
		typeof value !== "string" ||
		!new RegExp(`^\\d{1,${18 - places}}(?:\\.\\d{1,${places}})?$`).test(value)
	)
		fail(422, "Periksa format angka dan jumlah desimal.");
	const [whole, frac = ""] = value.split(".");
	const n = BigInt(whole + frac.padEnd(places, "0"));
	if (!zero && n === 0n) fail(422, "Nilai harus lebih besar dari nol.");
	return n;
}
export function decimal(n: bigint, p = 2) {
	const s = (n < 0n ? -n : n).toString().padStart(p + 1, "0");
	return `${(n < 0n ? "-" : "") + s.slice(0, -p)}.${s.slice(-p)}`;
}
export const qty = (v: unknown, z = false) => scaled(v, 3, z);
export const cents = (v: unknown, z = false) => scaled(v, 2, z);
export const multiply = (q: bigint, p: bigint) => (q * p + 500n) / 1000n;
export const portion = (total: bigint, part: bigint, whole: bigint) =>
	(total * part + whole / 2n) / whole;
export const slice = (
	total: bigint,
	used: bigint,
	add: bigint,
	whole: bigint,
) => portion(total, used + add, whole) - portion(total, used, whole);
export function date(v: unknown) {
	const s = str(v, 10);
	if (
		!/^\d{4}-\d\d-\d\d$/.test(s) ||
		!Number.isFinite(Date.parse(s)) ||
		new Date(s).toISOString().slice(0, 10) !== s
	)
		fail(422, "Tanggal tidak valid.");
	return s;
}
export function reference(v: unknown) {
	const s = str(v, 80).normalize("NFKC").toUpperCase().replace(/\s+/g, "");
	return str(s, 80);
}
export function rows(v: unknown): Input[] {
	if (
		!Array.isArray(v) ||
		!v.length ||
		v.length > 100 ||
		v.some((x) => !x || typeof x !== "object" || Array.isArray(x))
	)
		fail(422, "Isi satu sampai 100 baris dokumen.");
	return v;
}
export async function doc(
	db: DB,
	a: Actor,
	key: unknown,
	kind?: Kind,
	lock = false,
) {
	const [r] = await db.query(
		`SELECT p.*,DATE_FORMAT(effective_date,'%Y-%m-%d') business_date FROM purchase_documents p WHERE id=? AND unit_code=?${lock ? " FOR UPDATE" : ""}`,
		[id(key), a.unit],
	);
	if (!r || (kind && r.kind !== kind))
		fail(404, "Dokumen pengadaan tidak ditemukan.");
	return r;
}
export async function master(db: DB, a: Actor, key: unknown, kind: string) {
	const [r] = await db.query(
		"SELECT id,code FROM master_records WHERE id=? AND kind=? AND unit_code=? AND active=1 LOCK IN SHARE MODE",
		[id(key), kind, a.unit],
	);
	if (!r) fail(422, "Master tidak aktif atau berada di unit lain.");
	return r;
}
export async function history(
	db: DB,
	a: Actor,
	key: number,
	version: number,
	action: string,
	note: string,
) {
	await db.query(
		"INSERT INTO purchase_history(doc_id,version,actor_id,role_code,action,note) VALUES(?,?,?,?,?,?)",
		[key, version, a.id, a.role, action, note],
	);
}
export async function change(
	db: DB,
	a: Actor,
	d: { id: number; version: number },
	state: string,
	action: string,
	note: string,
) {
	await db.query(
		"UPDATE purchase_documents SET state=?,version=version+1 WHERE id=?",
		[state, d.id],
	);
	await history(db, a, d.id, d.version + 1, action, note);
	return { id: d.id, state, version: d.version + 1 };
}
export async function budgetChange(
	db: DB,
	key: number,
	committed: bigint,
	realized = 0n,
) {
	const c = decimal(committed),
		r = decimal(realized);
	const result = await db.query(
		"UPDATE purchase_budgets SET committed=committed+CAST(? AS DECIMAL(18,2)),realized=realized+CAST(? AS DECIMAL(18,2)) WHERE id=? AND committed+CAST(? AS DECIMAL(18,2))>=0 AND realized+CAST(? AS DECIMAL(18,2))>=0 AND committed+realized+CAST(? AS DECIMAL(18,2))+CAST(? AS DECIMAL(18,2))<=ceiling",
		[c, r, key, c, r, c, r],
	);
	if (!result.affectedRows)
		fail(409, "Anggaran tersedia tidak cukup. Revisi permintaan atau plafon.");
}
