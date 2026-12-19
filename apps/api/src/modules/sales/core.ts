import { createHash } from "node:crypto";
import { fail, id, str, type Actor } from "../../core/foundation.ts";
import {
	cents,
	decimal,
	qty,
	date,
	reference,
	multiply,
	portion,
	type DB,
	type Input,
} from "../purchase/common.ts";
import { lockPeriod, writeJournal } from "../m3/shared.ts";
export type Ctx = {
	db: DB;
	a: Actor;
	b: Input;
	day: string;
	doc: number;
	event: number;
	orders: Set<number>;
};
export type Handler = (ctx: Ctx) => Promise<void>;
export const netAt = (q: bigint, price: string) => multiply(q, cents(price));
export const taxAt = (net: bigint, bps: number) =>
	portion(net, BigInt(bps), 10000n);
export function choice(input: unknown, options: string[]) {
	const v = str(input);
	if (!options.includes(v)) fail(422, "Pilihan tidak sesuai.");
	return v;
}
export function whole(v: unknown, max: number) {
	const n = Number(v);
	if (v == null || v === "" || !Number.isInteger(n) || n < 0 || n > max)
		fail(422, "Angka di luar batas.");
	return n;
}
function stable(v: unknown): unknown {
	if (Array.isArray(v)) return v.map(stable);
	if (v && typeof v === "object")
		return Object.fromEntries(
			Object.entries(v)
				.sort(([a], [b]) => a.localeCompare(b))
				.map(([k, x]) => [k, stable(x)]),
		);
	return v;
}
export async function command(
	db: DB,
	a: Actor,
	kind: string,
	b: Input,
	handler: Handler,
) {
	const day = date(b.date),
		ref = reference(b.reference),
		hash = createHash("sha256")
			.update(JSON.stringify(stable({ ...b, reference: ref })))
			.digest("hex");
	await db.query("SELECT code FROM unit_kerja WHERE code=? FOR UPDATE", [a.unit]);
	const [old] = await db.query(
		"SELECT d.id,d.payload_hash,e.id event FROM dokumen_penjualan d JOIN pencatatan_transaksi e ON e.sale_id=d.id WHERE d.unit_code=? AND d.kind=? AND d.reference=?",
		[a.unit, kind, ref],
	);
	if (old) {
		if (old.payload_hash !== hash)
			fail(409, "Referensi sudah digunakan dengan rincian berbeda.");
		return { id: old.id, event: old.event };
	}
	// The partner form may assign a new document number on reload.
	const source = kind === "dispatch" ? "reservationId"
		: kind === "delivery" ? "shipmentId"
		: kind === "receipts" ? "bankId" : null;
	if (source && typeof b.evidence === "string" && b.evidence.trim()) {
		const [used] = await db.query(
			"SELECT reference FROM dokumen_penjualan WHERE unit_code=? AND kind=? AND CAST(JSON_VALUE(details,?) AS INTEGER)=? AND lower(trim(JSON_VALUE(details,'$.evidence')))=lower(?) LIMIT 1",
			[a.unit, kind, "$." + source, id(b[source]), b.evidence.trim()],
		);
		if (used) {
			const menu = kind === "receipts" ? "Treasury > Penerimaan dana"
				: kind === "dispatch" ? "Gudang > Surat jalan" : "Gudang > Serah terima";
			fail(409, "Bukti sudah dipakai pada " + used.reference + ". Cek " + menu + ". Gunakan bukti lain hanya untuk transaksi baru.");
		}
	}
	await lockPeriod(db, day);
	const doc = Number(
		(
			await db.query(
				"INSERT INTO dokumen_penjualan(unit_code,kind,reference,day,actor_id,payload_hash,details) VALUES(?,?,?,?,?,?,?)",
				[a.unit, kind, ref, day, a.id, hash, JSON.stringify(b)],
			)
		).insertId,
	);
	const event = Number(
		(await db.query("INSERT INTO pencatatan_transaksi(sale_id) VALUES(?)", [doc]))
			.insertId,
	);
	const orders = new Set<number>();
	await handler({ db, a, b, day, doc, event, orders });
	if (kind === "orders") orders.add(doc);
	for (const orderId of orders)
		await db.query(
			`INSERT INTO riwayat_pemenuhan_pesanan
 SELECT ?,l.id,COALESCE((SELECT SUM(r.remaining) FROM pencadangan_persediaan r WHERE r.line_id=l.id),0),
 COALESCE((SELECT SUM(s.pending) FROM surat_jalan s JOIN pencadangan_persediaan r ON r.id=s.reservation_id WHERE r.line_id=l.id),0),
 COALESCE((SELECT SUM(s.disputed) FROM surat_jalan s JOIN pencadangan_persediaan r ON r.id=s.reservation_id WHERE r.line_id=l.id),0),
 l.controlled,l.cancelled,l.billed FROM rincian_pesanan_penjualan l WHERE l.order_id=?`,
			[doc, orderId],
		);
	return { id: doc, event };
}
export async function source(c: Ctx, key: unknown, types: string[]) {
	const [s] = await c.db.query(
		"SELECT *,DATE_FORMAT(day,'%Y-%m-%d') effective FROM dokumen_penjualan WHERE id=? AND unit_code=?",
		[id(key), c.a.unit],
	);
	if (!s || !types.includes(s.kind))
		fail(404, "Dokumen sumber tidak tersedia di unit ini.");
	if (s.effective > c.day) fail(409, "Tanggal transaksi "+c.day+" mendahului dokumen "+s.reference+" ("+s.effective+"). Gunakan dokumen yang sudah berlaku atau tunggu tanggal sumber.");
	return s;
}
export async function order(c: Ctx, key: unknown, approved = true) {
	const s = await source(c, key, ["orders"]);
	const [o] = await c.db.query(
		"SELECT *,DATE_FORMAT(last_day,'%Y-%m-%d') latest FROM pesanan_penjualan WHERE id=? FOR UPDATE",
		[s.id],
	);
	if (approved && !o.approved_by) fail(409, "SO belum disetujui.");
	if (o.latest > c.day) fail(409, "Tanggal transaksi "+c.day+" mendahului aktivitas terakhir pesanan ("+o.latest+"). Periksa riwayat pesanan dan tanggal dokumen.");
	c.orders.add(s.id);
	await c.db.query("UPDATE pesanan_penjualan SET last_day=? WHERE id=?", [
		c.day,
		s.id,
	]);
	return { ...o, maker: s.actor_id };
}
export async function line(c: Ctx, key: unknown) {
	const [l] = await c.db.query(
		"SELECT l.*,k.customer_id,k.price,k.tax_bps,k.item_id,k.grade,k.control_point,k.billing_right,k.term_days,k.deposit,k.delivery_place FROM rincian_pesanan_penjualan l JOIN kontrak_penjualan k ON k.id=l.contract_id JOIN dokumen_penjualan d ON d.id=l.order_id WHERE l.id=? AND d.unit_code=? FOR UPDATE",
		[id(key), c.a.unit],
	);
	if (!l) fail(404, "Baris pesanan tidak ditemukan.");
	await order(c, l.order_id);
	return l;
}
export async function journal(c: Ctx, legs: Map<string, bigint>) {
	if ([...legs.values()].some((n) => n !== 0n))
		await writeJournal(c.db, c.a.unit, c.event, c.day, legs);
}
export async function openQty(db: DB, key: number) {
	const [r] = await db.query(
		"SELECT COALESCE(SUM(r.remaining),0) reserved,(SELECT COALESCE(SUM(s.pending+s.disputed),0) FROM surat_jalan s JOIN pencadangan_persediaan z ON z.id=s.reservation_id WHERE z.line_id=?) transit FROM pencadangan_persediaan r WHERE r.line_id=?",
		[key, key],
	);
	return { reserved: qty(r.reserved, true), transit: qty(r.transit, true) };
}
export const unbilledAccount = (right: string) =>
	right === "conditional" ? "1123" : "1122";
export const fundAccount = (kind: string) =>
	kind === "deposit" ? "2302" : kind === "unknown" ? "2301" : "2303";
export async function arChange(
	c: Ctx,
	invoice: number,
	openItem: number,
	delta: bigint,
) {
	const r = await c.db.query(
		"UPDATE utang_piutang SET outstanding_amount=outstanding_amount+CAST(? AS DECIMAL(18,2)) WHERE id=? AND kind='AR' AND outstanding_amount+CAST(? AS DECIMAL(18,2)) BETWEEN 0 AND original_amount",
		[decimal(delta), openItem, decimal(delta)],
	);
	if (!r.affectedRows) fail(409, "Saldo invoice tidak mencukupi.");
	await c.db.query("INSERT INTO mutasi_piutang VALUES(?,?,?)", [
		c.doc,
		invoice,
		decimal(delta),
	]);
}
export async function checkCustomer(c: Ctx, key: unknown) {
	const s = await source(c, key, ["customers"]);
	const [r] = await c.db.query("SELECT * FROM pelanggan WHERE id=?", [
		s.id,
	]);
	return r;
}
export async function exposure(db: DB, customer: number) {
	const lines = await db.query(
		"SELECT l.qty,l.cancelled,l.billed,k.price,k.tax_bps FROM rincian_pesanan_penjualan l JOIN pesanan_penjualan o ON o.id=l.order_id JOIN kontrak_penjualan k ON k.id=l.contract_id WHERE o.customer_id=? AND o.approved_by IS NOT NULL",
		[customer],
	);
	const [ar] = await db.query(
		"SELECT COALESCE(SUM(o.outstanding_amount),0) amount FROM utang_piutang o JOIN faktur_penjualan i ON i.open_item_id=o.id WHERE i.customer_id=?",
		[customer],
	);
	return lines.reduce(
		(
			sum: bigint,
			l: {
				qty: string;
				cancelled: string;
				price: string;
				tax_bps: number;
				billed: string;
			},
		) => {
			const n = netAt(qty(l.qty) - qty(l.cancelled, true), l.price);
			return sum + n + taxAt(n, l.tax_bps) - cents(l.billed, true);
		},
		cents(ar.amount, true),
	);
}
