import { fail, id, str } from "../../core/foundation.ts";
import { cents, decimal, reference } from "../purchase/common.ts";
import { statement, bank } from "../m3/finance.ts";
import {
	checkCustomer,
	choice,
	source,
	order,
	arChange,
	journal,
	fundAccount,
	type Ctx,
} from "./core.ts";
import { getInvoice } from "./billing.ts";
async function depositOrder(c: Ctx, customer: number, type: string) {
	if (type !== "deposit") return null;
	const o = await order(c, c.b.orderId);
	if (o.customer_id !== customer) fail(409, "Pelanggan berbeda dari SO.");
	return o.id;
}
async function newFund(
	c: Ctx,
	customer: number | null,
	orderId: number | null,
	tx: number | null,
	kind: string,
	amount: bigint,
) {
	await c.db.query("INSERT INTO dana_pelanggan VALUES(?,?,?,?,?,?,?)", [
		c.doc,
		customer,
		orderId,
		tx,
		kind,
		decimal(amount),
		decimal(amount),
	]);
	await c.db.query("INSERT INTO mutasi_dana_pelanggan VALUES(?,?,?)", [
		c.doc,
		c.doc,
		decimal(amount),
	]);
}
export async function receipt(c: Ctx) {
	const kind = choice(c.b.type, ["deposit", "credit", "unknown"]),
		cust =
			kind === "unknown" ? null : (await checkCustomer(c, c.b.customerId)).id;
	const orderId = await depositOrder(c, cust, kind),
		ba = await bank(c.db, c.a, id(c.b.bankId)),
		amount = cents(c.b.amount),
		evidence = str(c.b.evidence, 240);
	const tx = await statement(
		c.db,
		c.a,
		ba.id,
		{
			reference: reference(c.b.bankRef),
			amount: decimal(amount),
			date: c.day,
			direction: "in",
			payee: cust ? String(cust) : "Belum dikenal",
			destination: ba.code,
			evidence,
		},
		0n,
		true,
	);
	await newFund(c, cust, orderId, tx, kind, amount);
	if (kind !== "unknown")
		await journal(
			c,
			new Map([
				["2301", amount],
				[fundAccount(kind), -amount],
			]),
		);
}
async function fund(c: Ctx, key: unknown) {
	const d = await source(c, key, ["receipts", "classify", "credit-approve"]);
	const [f] = await c.db.query(
		"SELECT * FROM dana_pelanggan WHERE id=? FOR UPDATE",
		[d.id],
	);
	if (!f) fail(404, "Saldo dana tidak ditemukan.");
	const [later] = await c.db.query(
		"SELECT 1 FROM mutasi_dana_pelanggan x JOIN dokumen_penjualan d ON d.id=x.doc_id WHERE x.fund_id=? AND d.day>? LIMIT 1",
		[f.id, c.day],
	);
	if (later) fail(409, "Tanggal mendahului perubahan dana.");
	return f;
}
async function change(c: Ctx, key: number, delta: bigint) {
	const r = await c.db.query(
		"UPDATE dana_pelanggan SET remaining=remaining+CAST(? AS DECIMAL(18,2)) WHERE id=? AND remaining+CAST(? AS DECIMAL(18,2)) BETWEEN 0 AND amount",
		[decimal(delta), key, decimal(delta)],
	);
	if (!r.affectedRows) fail(409, "Saldo dana tidak mencukupi.");
	await c.db.query("INSERT INTO mutasi_dana_pelanggan VALUES(?,?,?)", [
		c.doc,
		key,
		decimal(delta),
	]);
}
async function free(
	c: Ctx,
	f: { id: number; remaining: string },
	amount: bigint,
) {
	const [r] = await c.db.query(
		"SELECT COALESCE(SUM(amount),0) held FROM pengembalian_dana WHERE fund_id=? AND approved_doc IS NOT NULL AND paid_tx IS NULL",
		[f.id],
	);
	if (amount + cents(r.held, true) > cents(f.remaining, true))
		fail(409, "Saldo tersedia tidak mencukupi.");
}
export async function classify(c: Ctx) {
	const f = await fund(c, c.b.fundId),
		amount = cents(c.b.amount);
	if (f.kind !== "unknown") fail(409, "Dana sudah dikenal.");
	const customer = await checkCustomer(c, c.b.customerId),
		kind = choice(c.b.type, ["credit", "deposit"]);
	str(c.b.evidence);
	const orderId = await depositOrder(c, customer.id, kind);
	await change(c, f.id, -amount);
	await newFund(c, customer.id, orderId, null, kind, amount);
	await journal(
		c,
		new Map([
			["2301", amount],
			[fundAccount(kind), -amount],
		]),
	);
}
export async function allocate(c: Ctx) {
	const f = await fund(c, c.b.fundId),
		i = await getInvoice(c, c.b.invoiceId),
		amount = cents(c.b.amount);
	if (f.customer_id !== i.customer_id)
		fail(409, "Pelanggan dana dan invoice berbeda.");
	await free(c, f, amount);
	if (f.kind === "deposit") {
		const [limit] = await c.db.query(
			"SELECT COALESCE(SUM(il.net+il.tax-il.credited_net-il.credited_tax),0) cap FROM rincian_faktur_penjualan il JOIN rincian_pesanan_penjualan l ON l.id=il.line_id WHERE invoice_id=? AND order_id=?",
			[i.id, f.order_id],
		);
		const [used] = await c.db.query(
			"SELECT COALESCE(SUM(a.amount),0) paid FROM alokasi_pembayaran a JOIN dana_pelanggan f ON f.id=a.fund_id WHERE a.invoice_id=? AND f.order_id=? AND a.reversed_by IS NULL",
			[i.id, f.order_id],
		);
		if (cents(used.paid, true) + amount > cents(limit.cap, true))
			fail(409, "DP melebihi porsi SO pada invoice.");
	}
	await change(c, f.id, -amount);
	await arChange(c, i.id, i.open_item_id, -amount);
	await c.db.query("INSERT INTO alokasi_pembayaran VALUES(?,?,?,?,NULL)", [
		c.doc,
		i.id,
		f.id,
		decimal(amount),
	]);
	await journal(
		c,
		new Map([
			[fundAccount(f.kind), amount],
			["1121", -amount],
		]),
	);
}
export async function reverse(c: Ctx) {
	const d = await source(c, c.b.allocationId, ["allocate"]);
	str(c.b.reason);
	const [a] = await c.db.query(
		"SELECT * FROM alokasi_pembayaran WHERE id=? FOR UPDATE",
		[d.id],
	);
	if (a.reversed_by) fail(409, "Alokasi sudah dibalik.");
	const f = await fund(c, a.fund_id),
		i = await getInvoice(c, a.invoice_id),
		amount = cents(a.amount);
	await arChange(c, i.id, i.open_item_id, amount);
	await change(c, f.id, amount);
	await c.db.query("UPDATE alokasi_pembayaran SET reversed_by=? WHERE id=?", [
		c.doc,
		d.id,
	]);
	await journal(
		c,
		new Map([
			["1121", amount],
			[fundAccount(f.kind), -amount],
		]),
	);
}
export async function refundRequest(c: Ctx) {
	const f = await fund(c, c.b.fundId);
	if (!f.customer_id) fail(409, "Identifikasi pelanggan sebelum refund.");
	const cust = await checkCustomer(c, f.customer_id),
		ba = await bank(c.db, c.a, id(c.b.bankId)),
		amt = cents(c.b.amount);
	str(c.b.reason);
	if (f.kind === "deposit") {
		const [unfinished] = await c.db.query(
			"SELECT id FROM rincian_pesanan_penjualan WHERE order_id=? AND qty>controlled+cancelled LIMIT 1",
			[f.order_id],
		);
		if (unfinished)
			fail(409, "Selesaikan atau batalkan sisa SO sebelum mengembalikan DP.");
	}
	await free(c, f, amt);
	await c.db.query(
		"INSERT INTO pengembalian_dana(id,fund_id,bank_id,amount,destination) VALUES(?,?,?,?,?)",
		[c.doc, f.id, ba.id, decimal(amt), cust.destination],
	);
}
export async function refund(c: Ctx, approve: boolean) {
	const d = await source(c, c.b.refundId, ["refund-requests"]),
		[r] = await c.db.query(
			"SELECT * FROM pengembalian_dana WHERE id=? FOR UPDATE",
			[d.id],
		);
	const f = await fund(c, r.fund_id),
		ba = await bank(c.db, c.a, r.bank_id),
		amount = cents(r.amount);
	if (approve) {
		if (r.approved_doc || d.actor_id === c.a.id)
			fail(409, "Refund perlu persetujuan terpisah.");
		await free(c, f, amount);
		const reserve = await c.db.query(
			"UPDATE kas_bank SET reserved=reserved+? WHERE id=? AND book_balance-reserved>=?",
			[r.amount, ba.id, r.amount],
		);
		if (!reserve.affectedRows) fail(409, "Dana bank tidak cukup.");
		await c.db.query("UPDATE pengembalian_dana SET approved_doc=? WHERE id=?", [
			c.doc,
			d.id,
		]);
		return;
	}
	if (!r.approved_doc || r.paid_tx)
		fail(409, "Refund sudah dibayar atau belum disetujui.");
	await source(c, r.approved_doc, ["refund-approve"]);
	const dest = str(c.b.destination);
	if (dest !== r.destination)
		fail(409, "Rekening tujuan berbeda dari persetujuan.");
	const tx = await statement(
		c.db,
		c.a,
		ba.id,
		{
			reference: reference(c.b.bankRef),
			date: c.day,
			evidence: str(c.b.evidence, 240),
			payee: String(f.customer_id),
			destination: dest,
			direction: "refund",
			amount: r.amount,
		},
		amount,
		true,
	);
	await change(c, f.id, -amount);
	await c.db.query("UPDATE pengembalian_dana SET paid_tx=? WHERE id=?", [tx, r.id]);
	await journal(
		c,
		new Map([
			[fundAccount(f.kind), amount],
			["1119", -amount],
		]),
	);
}
