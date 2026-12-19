import { digest } from "../../auth/password.ts";
import { fail, str, type Actor } from "../../core/foundation.ts";
import { recordOpenItem } from "../open-items.ts";
import {
	budgetChange,
	cents,
	change,
	decimal,
	doc,
	master,
	multiply,
	qty,
	slice,
	type DB,
} from "./common.ts";

type Legs = Map<string, bigint>;
function leg(legs: Legs, account: string, value: bigint) {
	legs.set(account, (legs.get(account) ?? 0n) + value);
}
async function journal(
	db: DB,
	a: Actor,
	event: number,
	date: string,
	legs: Legs,
) {
	const entries = [...legs].filter(([, v]) => v !== 0n);
	if (!entries.length) return null;
	if (entries.reduce((sum, [, v]) => sum + v, 0n) !== 0n)
		fail(409, "Jurnal tidak seimbang.");
	const r = await db.query(
		"INSERT INTO jurnal(event_id,effective_date) VALUES(?,?)",
		[event, date],
	);
	const key = Number(r.insertId);
	for (const [i, [code, value]] of entries.entries()) {
		const [account] = await db.query(
			"SELECT id FROM data_induk WHERE kind='account' AND unit_code=? AND code=? AND active=1 LOCK IN SHARE MODE",
			[a.unit, code],
		);
		if (!account) fail(422, `Aktifkan akun ${code} sebelum posting.`);
		await db.query("INSERT INTO jurnal_baris VALUES(?,?,?,?,?)", [
			key,
			i + 1,
			account.id,
			decimal(value > 0n ? value : 0n),
			decimal(value < 0n ? -value : 0n),
		]);
	}
	return key;
}
import { claimRawLot } from "../production/chronology.ts";
async function move(
	db: DB,
	event: number,
	item: number,
	location: number,
	lot: string,
	q: bigint,
	value: bigint,
) {
	const args = [item, location, lot, decimal(q, 3), decimal(value)];
	if (q > 0n)
		await db.query(
			"INSERT INTO persediaan VALUES(?,?,?,?,?) ON DUPLICATE KEY UPDATE qty=qty+VALUES(qty),amount=amount+VALUES(amount)",
			args,
		);
	else {
		const updated = await db.query(
			"UPDATE persediaan SET qty=qty+?,amount=amount+? WHERE item_id=? AND location_id=? AND lot=? AND qty>=? AND amount>=?",
			[
				decimal(q, 3),
				decimal(value),
				item,
				location,
				lot,
				decimal(-q, 3),
				decimal(-value),
			],
		);
		if (!updated.affectedRows) fail(409, "Saldo stok tidak cukup untuk retur.");
	}
	await db.query(
		"INSERT INTO mutasi_persediaan(event_id,item_id,location_id,lot,qty,amount) VALUES(?,?,?,?,?,?)",
		[event, ...args],
	);
}
async function source(db: DB, key: number) {
	const [r] = await db.query(
		`SELECT r.*,l.item_id,l.price,l.qty po_qty,l.used_qty received,p.location_id,p.vendor_id,p.budget_id
 FROM bukti_penerimaan_barang r JOIN rincian_pengadaan l ON l.id=r.po_line JOIN dokumen_pengadaan p ON p.id=l.doc_id WHERE r.doc_id=? FOR UPDATE`,
		[key],
	);
	if (!r) fail(404, "BPB tidak tersedia.");
	return r;
}
function basis(
	r: {
		accrual: string;
		accepted: string;
		billed: string;
		returned_unbilled: string;
	},
	q: bigint,
) {
	const whole = qty(r.accepted, true),
		used = qty(r.billed, true) + qty(r.returned_unbilled, true);
	if (q + used > whole)
		fail(409, "Kuantitas melebihi saldo BPB yang belum ditagih.");
	return slice(cents(r.accrual, true), used, q, whole);
}
async function receive(
	db: DB,
	a: Actor,
	key: number,
	event: number,
	legs: Legs,
) {
	const r = await source(db, key),
		q = qty(r.accepted, true),
		ordered = qty(r.po_qty),
		used = qty(r.received, true);
	const [reserved] = await db.query(
		`SELECT COALESCE(SUM(r.held-r.hold_resolved),0) held FROM bukti_penerimaan_barang r
 JOIN dokumen_pengadaan d ON d.id=r.doc_id WHERE r.po_line=? AND d.state='posted'`,
		[r.po_line],
	);
	if (
		!r.hold_source_id &&
		q + used + qty(reserved.held, true) + qty(r.held, true) > ordered
	)
		fail(409, "Penerimaan dan barang ditahan melampaui sisa PO.");
	if (q + used > ordered) fail(409, "Penerimaan melampaui sisa PO.");
	await master(db, a, r.item_id, "item");
	await master(db, a, r.location_id, "location");
	if (r.hold_source_id) {
		const resolved = await db.query(
			"UPDATE bukti_penerimaan_barang SET hold_resolved=hold_resolved+CAST(? AS DECIMAL(18,3)) WHERE doc_id=? AND hold_resolved+CAST(? AS DECIMAL(18,3))<=held",
			[
				decimal(q + qty(r.rejected, true), 3),
				r.hold_source_id,
				decimal(q + qty(r.rejected, true), 3),
			],
		);
		if (!resolved.affectedRows)
			fail(409, "Sisa barang ditahan sudah diselesaikan.");
	} else if (r.inspection_id)
		await db.query("INSERT INTO kendali_penerimaan_tbs VALUES(?,?)", [
			r.inspection_id,
			event,
		]);
	if (q === 0n) return;
	const value = slice(multiply(ordered, cents(r.price)), used, q, ordered);
	if (value <= 0n)
		fail(422, "Nilai penerimaan setelah pembulatan harus positif.");
	await db.query("UPDATE rincian_pengadaan SET used_qty=used_qty+? WHERE id=?", [
		r.accepted,
		r.po_line,
	]);
	await db.query("UPDATE bukti_penerimaan_barang SET accrual=? WHERE doc_id=?", [
		decimal(value),
		key,
	]);
	await budgetChange(db, r.budget_id, -value, value);
	await claimRawLot(db, r.item_id, r.location_id, r.lot, r.inspection_id);
	await move(db, event, r.item_id, r.location_id, r.lot, q, value);
	leg(legs, "1101", value);
	leg(legs, "2102", -value);
}
async function invoice(
	db: DB,
	a: Actor,
	key: number,
	event: number,
	legs: Legs,
) {
	const lines = await db.query(
		"SELECT * FROM alokasi_pembelian WHERE invoice_id=? ORDER BY receipt_id FOR UPDATE",
		[key],
	);
	let payable = 0n;
	for (const l of lines) {
		const r = await source(db, l.receipt_id),
			q = qty(l.qty),
			origin = basis(r, q),
			net = multiply(q, cents(l.price)),
			tax = cents(l.tax, true);
		if (net <= 0n) fail(422, "Nilai tagihan harus positif.");
		await db.query(
			"UPDATE bukti_penerimaan_barang SET billed=billed+? WHERE doc_id=?",
			[l.qty, r.doc_id],
		);
		await db.query("UPDATE alokasi_pembelian SET basis=?,net=? WHERE id=?", [
			decimal(origin),
			decimal(net),
			l.id,
		]);
		leg(legs, "2102", origin);
		leg(legs, "5101", net - origin);
		leg(legs, "1191", tax);
		payable += net + tax;
	}
	leg(legs, "2101", -payable);
	await recordOpenItem(db, event, a.unit, "AP", 1, decimal(payable));
}
async function returnGoods(db: DB, key: number, event: number, legs: Legs) {
	const [ret] = await db.query(
		"SELECT * FROM retur_pembelian WHERE doc_id=?",
		[key],
	);
	const r = await source(db, ret.receipt_id),
		q = qty(ret.qty);
	let stock: bigint;
	if (ret.allocation_id) {
		const [l] = await db.query(
			"SELECT * FROM alokasi_pembelian WHERE id=? AND receipt_id=? FOR UPDATE",
			[ret.allocation_id, r.doc_id],
		);
		const used = qty(l.returned_qty, true),
			whole = qty(l.qty);
		if (used + q > whole) fail(409, "Retur melampaui saldo alokasi tagihan.");
		stock = slice(cents(l.basis, true), used, q, whole);
		const bill = slice(cents(l.net, true), used, q, whole),
			tax = slice(cents(l.tax, true), used, q, whole);
		const [ap] = await db.query(
			"SELECT o.* FROM utang_piutang o JOIN pencatatan_transaksi e ON e.id=o.event_id WHERE e.purchase_id=? AND o.kind='AP' FOR UPDATE",
			[l.invoice_id],
		);
		if (!ap) fail(409, "Utang sumber tidak tersedia.");
		const [reserved] = await db.query(
			"SELECT COALESCE(SUM(a.claimed),0) amount FROM percobaan_pembayaran a JOIN rincian_voucher_pembayaran l ON l.id=a.line_id WHERE l.open_item_id=? AND a.active_line IS NOT NULL",
			[ap.id],
		);
		if (cents(reserved.amount, true) > 0n)
			fail(
				409,
				"Rekonsiliasi pembayaran aktif sebelum memposting retur atas invoice.",
			);
		const balance = cents(ap.outstanding_amount, true),
			credit = bill + tax,
			offset = credit < balance ? credit : balance,
			claim = credit - offset;
		await db.query(
			"UPDATE alokasi_pembelian SET returned_qty=returned_qty+? WHERE id=?",
			[ret.qty, l.id],
		);
		if (offset)
			await db.query(
				"UPDATE utang_piutang SET outstanding_amount=outstanding_amount-? WHERE id=?",
				[decimal(offset), ap.id],
			);
		if (claim)
			await db.query("INSERT INTO kredit_pemasok VALUES(?,?,?,?)", [
				event,
				r.vendor_id,
				decimal(claim),
				decimal(claim),
			]);
		leg(legs, "2101", offset);
		leg(legs, "1192", claim);
		leg(legs, "1191", -tax);
		leg(legs, "5101", stock - bill);
	} else {
		stock = basis(r, q);
		await db.query(
			"UPDATE bukti_penerimaan_barang SET returned_unbilled=returned_unbilled+? WHERE doc_id=?",
			[ret.qty, r.doc_id],
		);
		leg(legs, "2102", stock);
	}
	await move(db, event, r.item_id, r.location_id, r.lot, -q, -stock);
	leg(legs, "1101", -stock);
	if (stock) await budgetChange(db, r.budget_id, 0n, -stock);
}
export async function postPurchase(
	db: DB,
	a: Actor,
	key: number,
	expected: number,
	token: unknown,
	routeKind: string,
) {
	const command = str(token, 96);
	if (!/^[A-Za-z0-9._:-]+$/.test(command))
		fail(422, "Kunci perintah tidak valid.");
	const stamp = digest([routeKind, key, expected].join(":"));
	const first = await doc(db, a, key);
	const [period] = await db.query(
		"SELECT closed FROM periode_akuntansi WHERE month_key=? LOCK IN SHARE MODE",
		[first.business_date.slice(0, 7)],
	);
	const d = await doc(db, a, key, undefined, true);
	if (routeKind !== d.kind || !["BPB", "INV", "RET"].includes(d.kind))
		fail(404, "Jenis sumber tidak sesuai.");
	const [old] = await db.query(
		"SELECT request_hash FROM tindakan_pengadaan WHERE actor_id=? AND command_key=?",
		[a.id, command],
	);
	if (old && old.request_hash !== stamp)
		fail(409, "Kunci perintah sudah terpakai.");
	const [prior] = await db.query(
		"SELECT e.id eventId,j.id journalId FROM pencatatan_transaksi e LEFT JOIN jurnal j ON j.event_id=e.id WHERE e.purchase_id=?",
		[key],
	);
	let eventId: number, journalId: number | null;
	if (prior) {
		if (expected !== d.version - 1) fail(412, "Versi asal tidak sesuai.");
		({ eventId, journalId } = prior);
	} else {
		if (!period || period.closed) fail(409, "Periode posting belum terbuka.");
		if (expected !== d.version) fail(412, "Versi dokumen berubah.");
		if (d.state !== (d.kind === "BPB" ? "submitted" : "approved"))
			fail(409, "Status belum siap posting.");
		const inserted = await db.query(
			"INSERT INTO pencatatan_transaksi(purchase_id) VALUES(?)",
			[key],
		);
		eventId = Number(inserted.insertId);
		const legs: Legs = new Map();
		if (d.kind === "BPB") await receive(db, a, key, eventId, legs);
		if (d.kind === "INV") await invoice(db, a, key, eventId, legs);
		if (d.kind === "RET") await returnGoods(db, key, eventId, legs);
		journalId = await journal(db, a, eventId, d.business_date, legs);
		await change(db, a, d, "posted", "post", `Posting ${d.kind}`);
	}
	if (!old)
		await db.query("INSERT INTO tindakan_pengadaan VALUES(?,?,?,?)", [
			a.id,
			command,
			stamp,
			eventId,
		]);
	return {
		id: key,
		eventId,
		journalId,
		version: expected + 1,
		state: "posted",
	};
}
