import { fail, id, str } from "../../core/foundation.ts";
import { qty, cents, decimal, rows, slice, date } from "../purchase/common.ts";
import { addLeg } from "../m3/shared.ts";
import { recordOpenItem } from "../open-items.ts";
import {
	source,
	line,
	netAt,
	taxAt,
	unbilledAccount,
	journal,
	arChange,
	choice,
	type Ctx,
} from "./core.ts";
import { shipment, transfer } from "./logistics.ts";
import { code } from "../production/shared.ts";
import { postProductFlow } from "../inventory/product-pools.ts";
export async function controlLine(c: Ctx, key: unknown) {
	const [x] = await c.db.query(
		"SELECT t.*,r.line_id FROM pengalihan_kendali t JOIN surat_jalan s ON s.id=t.shipment_id JOIN pencadangan_persediaan r ON r.id=s.reservation_id JOIN dokumen_penjualan d ON d.id=t.id WHERE t.id=? AND d.unit_code=? AND d.day<=? FOR UPDATE",
		[id(key), c.a.unit, c.day],
	);
	if (!x) fail(404, "Porsi serah terima tidak ditemukan.");
	return { x, l: await line(c, x.line_id) };
}
function dueDate(day: string, days: number) {
	const d = new Date(`${day}T00:00:00Z`);
	d.setUTCDate(d.getUTCDate() + days);
	return d.toISOString().slice(0, 10);
}
export async function invoice(c: Ctx) {
	const legs = new Map<string, bigint>(),
		lines: {
			id: number;
			control: number | null;
			q: bigint;
			n: bigint;
			t: bigint;
		}[] = [];
	let cust = 0,
		terms = -1,
		totalNet = 0n,
		totalTax = 0n;
	const billed = new Map<number, bigint>();
	for (const input of rows(c.b.lines)) {
		const q = qty(input.qty);
		let value: bigint;
		if (!!input.controlId === !!input.lineId)
			fail(422, "Pilih satu sumber tagihan per baris.");
		const ctrl = input.controlId ? await controlLine(c, input.controlId) : null;
		const l = ctrl ? ctrl.l : await line(c, input.lineId);
		if (cust && (cust !== l.customer_id || terms !== l.term_days))
			fail(409, "Pelanggan dan termin invoice gabungan harus sama.");
		cust = l.customer_id;
		terms = l.term_days;
		if (ctrl) {
			const x = ctrl.x,
				used = qty(x.billed_qty, true),
				available = qty(x.qty) - qty(x.pre_qty, true);
			if (q + used > available)
				fail(409, "Jumlah melebihi sisa penyerahan yang dapat ditagih.");
			value = slice(
				cents(x.net, true) - cents(x.pre_net, true),
				used,
				q,
				available,
			);
			await c.db.query(
				"UPDATE pengalihan_kendali SET billed_qty=billed_qty+? WHERE id=?",
				[decimal(q, 3), x.id],
			);
			addLeg(legs, unbilledAccount(l.billing_right), -value);
		} else {
			const used = qty(l.advance_qty, true);
			if (
				l.billing_right !== "advance" ||
				qty(l.controlled, true) > 0n ||
				used + q > qty(l.qty) - qty(l.cancelled, true)
			)
				fail(409, "Tagihan awal tidak diizinkan atau melebihi pesanan.");
			value = netAt(used + q, l.price) - netAt(used, l.price);
			await c.db.query(
				"UPDATE rincian_pesanan_penjualan SET advance_qty=advance_qty+? WHERE id=?",
				[decimal(q, 3), l.id],
			);
			addLeg(legs, "2304", -value);
		}
		if (value <= 0n)
			fail(422, "Nilai tagihan setelah pembulatan harus positif.");
		if (!billed.has(l.id)) {
			const [prev] = await c.db.query(
				"SELECT COALESCE(SUM(net),0) amount FROM rincian_faktur_penjualan WHERE line_id=?",
				[l.id],
			);
			billed.set(l.id, cents(prev.amount, true));
		}
		const before = billed.get(l.id) ?? 0n,
			tax = taxAt(before + value, l.tax_bps) - taxAt(before, l.tax_bps);
		billed.set(l.id, before + value);
		totalNet += value;
		totalTax += tax;
		lines.push({ id: l.id, control: ctrl?.x.id ?? null, q, n: value, t: tax });
		await c.db.query("UPDATE rincian_pesanan_penjualan SET billed=billed+? WHERE id=?", [
			decimal(value + tax),
			l.id,
		]);
	}
	const total = totalNet + totalTax,
		due = dueDate(c.day, terms);
	if (c.b.due && date(c.b.due) !== due)
		fail(422, "Jatuh tempo mengikuti termin kontrak.");
	const open = await recordOpenItem(
		c.db,
		c.event,
		c.a.unit,
		"AR",
		c.doc,
		decimal(total),
	);
	await c.db.query("INSERT INTO faktur_penjualan VALUES(?,?,?,?,?,?)", [
		c.doc,
		cust,
		open,
		due,
		decimal(totalNet),
		decimal(totalTax),
	]);
	for (const l of lines)
		await c.db.query(
			"INSERT INTO rincian_faktur_penjualan(invoice_id,line_id,control_id,qty,net,tax) VALUES(?,?,?,?,?,?)",
			[c.doc, l.id, l.control, decimal(l.q, 3), decimal(l.n), decimal(l.t)],
		);
	await c.db.query("INSERT INTO mutasi_piutang VALUES(?,?,?)", [
		c.doc,
		c.doc,
		decimal(total),
	]);
	addLeg(legs, "1121", total);
	addLeg(legs, "2305", -totalTax);
	await journal(c, legs);
}
export async function getInvoice(c: Ctx, key: unknown) {
	const s = await source(c, key, ["invoices"]);
	const [later] = await c.db.query(
		"SELECT 1 FROM mutasi_piutang a JOIN dokumen_penjualan d ON d.id=a.doc_id WHERE invoice_id=? AND d.day>? LIMIT 1",
		[s.id, c.day],
	);
	if (later) fail(409, "Tanggal mendahului perubahan piutang.");
	const [r] = await c.db.query(
		"SELECT i.*,o.outstanding_amount FROM faktur_penjualan i JOIN utang_piutang o ON o.id=i.open_item_id WHERE i.id=? FOR UPDATE",
		[s.id],
	);
	return r;
}
export async function receiveReturn(c: Ctx) {
	const { x, l } = await controlLine(c, c.b.controlId),
		q = qty(c.b.qty);
	str(c.b.note);
	str(c.b.evidence);
	if (q + qty(x.returned_qty, true) > qty(x.qty))
		fail(409, "Retur melebihi penyerahan.");
	const f = await postProductFlow(
		c.db,
		c.event,
		1,
		l.item_id,
		await code(c.db, c.a, "location", "RET-Q"),
		`RET-${c.doc}`,
		q,
		x.flow_id,
	);
	await c.db.query(
		"UPDATE pengalihan_kendali SET returned_qty=returned_qty+? WHERE id=?",
		[decimal(q, 3), x.id],
	);
	await c.db.query("INSERT INTO retur_penjualan VALUES(?,?,?,?,?,?,?)", [
		c.doc,
		x.shipment_id,
		x.id,
		l.item_id,
		decimal(q, 3),
		decimal(q, 3),
		l.grade,
	]);
	await journal(
		c,
		new Map([
			["1101", f.value],
			["5302", -f.value],
		]),
	);
}
export async function returnQC(c: Ctx) {
	const s = await source(c, c.b.returnId, ["returns", "dispute"]);
	const [r] = await c.db.query(
		"SELECT * FROM retur_penjualan WHERE id=? FOR UPDATE",
		[s.id],
	);
	if (!r) fail(404, "Retur tidak tersedia.");
	const { l } = await shipment(c, r.shipment_id);
	const q = qty(c.b.qty),
		kind = choice(c.b.decision, ["release", "downgrade", "scrap"]);
	str(c.b.result);
	if (q > qty(r.remaining, true)) fail(409, "Melebihi sisa karantina.");
	const loc = await code(c.db, c.a, "location", "RET-Q"),
		lot = `RET-${s.id}`;
	if (kind === "scrap") {
		const flow = await postProductFlow(
			c.db,
			c.event,
			1,
			l.item_id,
			loc,
			lot,
			q,
		);
		await journal(
			c,
			new Map([
				["5301", flow.value],
				["1101", -flow.value],
			]),
		);
	} else {
		const [dest] = await c.db.query(
			"SELECT id FROM data_induk WHERE unit_code=? AND kind='location' AND active=1 AND code NOT IN ('KAR','ULANG','RET-Q','TRANSIT') AND id=?",
			[c.a.unit, id(c.b.locationId)],
		);
		if (!dest) fail(422, "Gudang jual tidak tersedia.");
		await transfer(c, l.item_id, loc, lot, dest.id, `QC-S-${c.doc}`, q);
		await c.db.query("INSERT INTO lot_retur_lulus_mutu VALUES(?,?,?,?,?)", [
			c.doc,
			s.id,
			l.item_id,
			dest.id,
			kind === "release" ? r.grade : str(c.b.grade, 32),
		]);
	}
	await c.db.query(
		"UPDATE retur_penjualan SET remaining=remaining-? WHERE id=?",
		[decimal(q, 3), s.id],
	);
}
export async function creditNote(c: Ctx) {
	const [l] = await c.db.query("SELECT * FROM rincian_faktur_penjualan WHERE id=?", [
		id(c.b.invoiceLineId),
	]);
	if (!l) fail(404, "Baris invoice tidak ditemukan.");
	await getInvoice(c, l.invoice_id);
	const n = cents(c.b.net),
		used = cents(l.credited_net, true),
		total = cents(l.net);
	str(c.b.reason);
	if (n + used > total) fail(409, "Koreksi melebihi nilai invoice.");
	if (!l.control_id) {
		// Advance invoices earn their rights in issue order on each SO line.
		const { order_id } = await line(c, l.line_id);
		const [earned] = await c.db.query(
			"SELECT COALESCE(SUM(t.pre_net),0) amount FROM pengalihan_kendali t JOIN surat_jalan s ON s.id=t.shipment_id JOIN pencadangan_persediaan r ON r.id=s.reservation_id WHERE r.line_id=?",
			[l.line_id],
		);
		const [earlier] = await c.db.query(
			"SELECT COALESCE(SUM(net),0) amount FROM rincian_faktur_penjualan WHERE line_id=? AND control_id IS NULL AND id<?",
			[l.line_id, l.id],
		);
		if (n + used + cents(earlier.amount, true) > cents(earned.amount, true))
			fail(
				409,
				`Nota kredit SO ${order_id} melebihi bagian tagihan awal yang telah diserahkan.`,
			);
	}
	let ret = null;
	if (c.b.returnId) {
		ret = (await source(c, c.b.returnId, ["returns"])).id;
		const [r] = await c.db.query(
			"SELECT r.qty,t.id control_id,t.net,t.qty control_qty,z.line_id FROM retur_penjualan r JOIN pengalihan_kendali t ON t.id=r.control_id JOIN surat_jalan s ON s.id=t.shipment_id JOIN pencadangan_persediaan z ON z.id=s.reservation_id WHERE r.id=?",
			[ret],
		);
		if (
			!r ||
			l.line_id !== r.line_id ||
			(l.control_id && l.control_id !== r.control_id)
		)
			fail(409, "Sumber retur berbeda dari tagihan.");
		const [prior] = await c.db.query(
			"SELECT COALESCE(SUM(net),0) used FROM nota_kredit WHERE return_id=?",
			[ret],
		);
		if (
			cents(prior.used, true) + n >
			slice(cents(r.net), 0n, qty(r.qty), qty(r.control_qty))
		)
			fail(409, "Nilai koreksi melebihi porsi retur.");
	}
	const t = slice(cents(l.tax, true), used, n, total);
	await c.db.query("INSERT INTO nota_kredit VALUES(?,?,?,?,?,NULL)", [
		c.doc,
		l.id,
		ret,
		decimal(n),
		decimal(t),
	]);
	// Reserve this portion until its independent approval.
	await c.db.query(
		"UPDATE rincian_faktur_penjualan SET credited_net=credited_net+?,credited_tax=credited_tax+? WHERE id=?",
		[decimal(n), decimal(t), l.id],
	);
}
export async function approveCredit(c: Ctx) {
	const d = await source(c, c.b.noteId, ["credit-notes"]);
	if (d.actor_id === c.a.id) fail(409, "Perlu persetujuan terpisah.");
	const [n] = await c.db.query(
		"SELECT n.*,l.invoice_id FROM nota_kredit n JOIN rincian_faktur_penjualan l ON l.id=n.invoice_line_id WHERE n.id=? FOR UPDATE",
		[d.id],
	);
	if (n.approved_doc) fail(409, "Nota sudah diposting.");
	const i = await getInvoice(c, n.invoice_id),
		net = cents(n.net),
		t = cents(n.tax, true),
		gross = net + t,
		ar = cents(i.outstanding_amount, true),
		offset = gross < ar ? gross : ar,
		credit = gross - offset;
	if (offset) await arChange(c, i.id, i.open_item_id, -offset);
	if (credit) {
		await c.db.query(
			"INSERT INTO dana_pelanggan VALUES(?,?,NULL,NULL,'credit',?,?)",
			[c.doc, i.customer_id, decimal(credit), decimal(credit)],
		);
		await c.db.query("INSERT INTO mutasi_dana_pelanggan VALUES(?,?,?)", [
			c.doc,
			c.doc,
			decimal(credit),
		]);
	}
	await c.db.query("UPDATE nota_kredit SET approved_doc=? WHERE id=?", [
		c.doc,
		d.id,
	]);
	await journal(
		c,
		new Map([
			["4102", net],
			["2305", t],
			["1121", -offset],
			["2303", -credit],
		]),
	);
}
