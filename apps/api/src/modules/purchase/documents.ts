import {currentRate} from "../item-rates.ts";
import { fail, id, str, type Actor } from "../../core/foundation.ts";
import {
	budgetChange,
	cents,
	change,
	date,
	decimal,
	doc,
	history,
	master,
	multiply,
	qty,
	reference,
	rows,
	slice,
	type DB,
	type Input,
	type Kind,
} from "./common.ts";

async function line(
	db: DB,
	docId: number,
	itemId: number,
	q: bigint,
	price: bigint,
	parent: number | null,
) {
	if (multiply(q, price) <= 0n)
		fail(422, "Nilai baris setelah pembulatan harus positif.");
	await db.query(
		"INSERT INTO rincian_pengadaan(doc_id,parent_line,item_id,qty,price) VALUES(?,?,?,?,?)",
		[docId, parent, itemId, decimal(q, 3), decimal(price)],
	);
}
export async function createPurchase(db: DB, a: Actor, kind: Kind, b: Input) {
	const businessDate = date(b.date),
		ref = reference(b.reference),
		note = str(b.note, 240);
	let budget = null,
		vendor = null,
		location = null,
		parent = null,
		due = null;
	const sourceKind: Partial<Record<Kind, Kind>> = {
		RFQ: "PR",
		QUOTE: "RFQ",
		PO: "QUOTE",
		BPB: "PO",
		RET: "BPB",
	};
	if (sourceKind[kind]) {
		parent = await doc(db, a, b.parentId, sourceKind[kind], true);
		const expected = (
			{
				RFQ: "approved",
				QUOTE: "recorded",
				PO: "recorded",
				BPB: "sent",
				RET: "posted",
			} as Record<string, string>
		)[kind];
		if (parent.state !== expected || parent.business_date > businessDate)
			fail(409, "Periksa tanggal dan status dokumen sumber.");
		budget = parent.budget_id;
		vendor = parent.vendor_id;
		location = parent.location_id;
	}
	if (kind === "PR") {
		const [r] = await db.query(
			"SELECT b.id FROM anggaran_pembelian b JOIN data_induk m ON m.id=b.center_id WHERE b.id=? AND b.month_key=? AND m.unit_code=? AND m.active=1",
			[id(b.budgetId), businessDate.slice(0, 7), a.unit],
		);
		if (!r) fail(422, "Anggaran tidak sesuai unit atau bulan PR.");
		budget = r.id;
		due = date(b.dueDate);
	}
	if (kind === "QUOTE" || kind === "INV")
		vendor = (await master(db, a, b.vendorId, "party")).id;
	if (kind === "PO") {
		location = (await master(db, a, b.locationId, "location")).id;
		due = date(b.dueDate);
	}
	if (kind === "INV") due = date(b.dueDate);
	if (due && due < businessDate)
		fail(422, "Tanggal kebutuhan atau jatuh tempo mendahului dokumen.");
	const state = ["QUOTE", "RFQ"].includes(kind) ? "recorded" : "submitted";
	const result = await db.query(
		"INSERT INTO dokumen_pengadaan(unit_code,kind,reference,parent_id,budget_id,vendor_id,location_id,effective_date,due_date,note,created_by,state) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
		[
			a.unit,
			kind,
			ref,
			parent?.id ?? null,
			budget,
			vendor,
			location,
			businessDate,
			due,
			note,
			a.id,
			state,
		],
	);
	const key = Number(result.insertId);
	if (kind === "PR") {
		for (const r of rows(b.lines)) {
			const m = await master(db, a, r.itemId, "item");
			const rate=await currentRate(db,a.unit,m.id,"buy");
 if(r.rateId!=null && (!rate||rate.id!==id(r.rateId)||cents(r.price)!==cents(rate.price)))fail(409,"Harga acuan barang telah berubah. Gudang perlu memuat ulang Permintaan pembelian dan memeriksa total terbaru.");
 await line(db, key, m.id, qty(r.qty), cents(r.price??rate?.price), null);
		}
	}
	if (kind === "QUOTE" || kind === "PO") {
		const source = kind === "QUOTE" ? parent.parent_id : parent.id;
		for (const r of rows(b.lines)) {
			const [l] = await db.query(
				"SELECT * FROM rincian_pengadaan WHERE id=? AND doc_id=?",
				[id(r.lineId), source],
			);
			if (!l) fail(422, "Baris tidak merujuk dokumen sumber.");
			const q = qty(r.qty);
			if (q > qty(l.qty)) fail(409, "Kuantitas melampaui sumber.");
			await line(
				db,
				key,
				l.item_id,
				q,
				kind === "QUOTE" ? cents(r.price) : cents(l.price),
				l.id,
			);
		}
	}
	if (kind === "BPB") {
		const [l] = await db.query(
			"SELECT l.*,m.code FROM rincian_pengadaan l JOIN data_induk m ON m.id=l.item_id WHERE l.id=? AND l.doc_id=?",
			[id(b.lineId), parent.id],
		);
		if (!l) fail(422, "Baris PO tidak sesuai.");
		const accepted = qty(b.accepted, true),
			held = qty(b.held ?? "0", true),
			rejected = qty(b.rejected ?? "0", true);
		if (accepted + held + rejected === 0n) fail(422, "Isi hasil penerimaan.");
		let inspection = b.inspectionId ? id(b.inspectionId) : null;
		const holdSource = b.holdSourceId
			? await doc(db, a, b.holdSourceId, "BPB")
			: null;
		if (holdSource) {
			const [heldReceipt] = await db.query(
				"SELECT po_line,inspection_id,lot,held-hold_resolved remaining FROM bukti_penerimaan_barang WHERE doc_id=?",
				[holdSource.id],
			);
			if (
				holdSource.state !== "posted" ||
				holdSource.business_date > businessDate ||
				heldReceipt.po_line !== l.id ||
				heldReceipt.lot !== str(b.lot, 60) ||
				held > 0n ||
				inspection ||
				accepted + rejected > qty(heldReceipt.remaining, true)
			)
				fail(
					422,
					"Penyelesaian tahan harus sesuai lot, baris PO dan sisa tahan BPB asal.",
				);
			inspection = heldReceipt.inspection_id;
		}
		if (l.code === "TBS" && !holdSource) {
			const [i] = await db.query(
				"SELECT * FROM pemeriksaan_penerimaan WHERE id=? AND unit_code=? AND source_kind='purchase' AND vendor_id=? AND inspected_on<=?",
				[inspection, a.unit, vendor, businessDate],
			);
			if (
				!i ||
				accepted + held + rejected !== qty(i.net_qty) - qty(i.deduction, true)
			)
				fail(
					422,
					"BPB TBS harus sesuai netto setelah grading dari tiket pembelian yang disahkan.",
				);
		} else if (inspection && !holdSource)
			fail(422, "Tiket TBS hanya untuk barang TBS.");
		await db.query(
			"INSERT INTO bukti_penerimaan_barang(doc_id,po_line,inspection_id,lot,accepted,held,rejected,hold_source_id) VALUES(?,?,?,?,?,?,?,?)",
			[
				key,
				l.id,
				inspection,
				str(b.lot, 60),
				decimal(accepted, 3),
				decimal(held, 3),
				decimal(rejected, 3),
				holdSource?.id ?? null,
			],
		);
	}
	if (kind === "INV") {
		const supplier = await master(db, a, vendor, "party");
		await db.query("INSERT INTO referensi_faktur_pemasok VALUES(?,?,?)", [
			supplier.code,
			ref,
			key,
		]);
		for (const r of rows(b.lines)) {
			const receipt = await doc(db, a, r.receiptId, "BPB");
			if (
				receipt.state !== "posted" ||
				receipt.vendor_id !== vendor ||
				receipt.business_date > businessDate
			)
				fail(422, "BPB pemasok belum sesuai.");
			await db.query(
				"INSERT INTO alokasi_pembelian(invoice_id,receipt_id,qty,price,tax) VALUES(?,?,?,?,?)",
				[
					key,
					receipt.id,
					decimal(qty(r.qty), 3),
					decimal(cents(r.price)),
					decimal(cents(r.tax ?? "0", true)),
				],
			);
		}
	}
	if (kind === "RET") {
		let allocation = null;
		if (b.allocationId) {
			allocation = id(b.allocationId);
			const [r] = await db.query(
				"SELECT i.id FROM alokasi_pembelian l JOIN dokumen_pengadaan i ON i.id=l.invoice_id WHERE l.id=? AND l.receipt_id=? AND i.state='posted' AND i.effective_date<=?",
				[allocation, parent.id, businessDate],
			);
			if (!r) fail(422, "Alokasi tagihan tidak sesuai.");
		}
		await db.query("INSERT INTO retur_pembelian VALUES(?,?,?,?)", [
			key,
			parent.id,
			allocation,
			decimal(qty(b.qty), 3),
		]);
		if (allocation) {
			const supplier = await master(db, a, vendor, "party");
			await db.query("INSERT INTO nota_kredit_pemasok VALUES(?,?,?)", [
				supplier.code,
				reference(b.creditNote),
				key,
			]);
		}
	}
	await history(db, a, key, 1, state, JSON.stringify(b));
	return { id: key, state, version: 1 };
}

export async function approvePurchase(
	db: DB,
	a: Actor,
	key: number,
	expected: number,
	action: string,
	b: Input,
) {
	const d = await doc(db, a, key, undefined, true);
	if (d.version !== expected) fail(412, "Versi telah berubah.");
	if (action === "send") {
		if (d.kind !== "PO" || d.state !== "approved")
			fail(409, "PO belum disetujui.");
		return change(
			db,
			a,
			d,
			"sent",
			"send",
			"PO siap disampaikan kepada pemasok",
		);
	}
	if (action === "revise") {
		if (
			!["submitted", "returned"].includes(d.state) ||
			d.created_by !== a.id ||
			!["PR", "PO", "INV", "RET"].includes(d.kind)
		)
			fail(
				409,
				"Masuk dengan akun penyusun dan pilih dokumen yang masih diajukan atau perlu revisi.",
			);
		const note = str(b.note, 240);
		if (d.kind === "RET") {
			await db.query("UPDATE retur_pembelian SET qty=? WHERE doc_id=?", [
				decimal(qty(b.qty), 3),
				key,
			]);
			await db.query("UPDATE dokumen_pengadaan SET note=? WHERE id=?", [
				note,
				key,
			]);
			return change(db, a, d, "submitted", "revise", JSON.stringify(b));
		}
		const values = rows(b.lines);
		const stored = await db.query(
			d.kind === "INV"
				? "SELECT id FROM alokasi_pembelian WHERE invoice_id=? ORDER BY id"
				: "SELECT id FROM rincian_pengadaan WHERE doc_id=? ORDER BY id",
			[key],
		);
		if (values.length !== stored.length)
			fail(422, "Revisi harus mencakup seluruh baris.");
		for (const [i, r] of values.entries()) {
			if (id(r.id) !== stored[i].id)
				fail(422, "Identitas baris revisi berbeda.");
			if (d.kind === "INV")
				await db.query(
					"UPDATE alokasi_pembelian SET qty=?,price=?,tax=? WHERE id=?",
					[
						decimal(qty(r.qty), 3),
						decimal(cents(r.price)),
						decimal(cents(r.tax ?? "0", true)),
						r.id,
					],
				);
			else if (d.kind === "PR")
				await db.query("UPDATE rincian_pengadaan SET qty=?,price=? WHERE id=?", [
					decimal(qty(r.qty), 3),
					decimal(cents(r.price)),
					r.id,
				]);
			else
				await db.query("UPDATE rincian_pengadaan SET qty=? WHERE id=?", [
					decimal(qty(r.qty), 3),
					r.id,
				]);
		}
		await db.query("UPDATE dokumen_pengadaan SET note=? WHERE id=?", [
			note,
			key,
		]);
		return change(db, a, d, "submitted", "revise", JSON.stringify(b));
	}
	const correction =
		action === "return" &&
		d.state === "approved" &&
		["RET", "INV"].includes(d.kind);
	if ((d.state !== "submitted" && !correction) || d.created_by === a.id)
		fail(409, "Keputusan memerlukan pengajuan dari pengguna lain.");
	if (action === "return") {
		if (!["PR", "PO", "INV", "RET"].includes(d.kind))
			fail(409, "Jenis dokumen tidak mendukung revisi.");
		return change(db, a, d, "returned", "return", str(b.note, 240));
	}
	if (!["PR", "PO", "INV", "RET"].includes(d.kind))
		fail(409, "Jenis dokumen tidak memerlukan persetujuan ini.");
	const reason = str(b.note, 240);
	if (d.kind === "INV") {
		const [discrepancy] = await db.query(
			`SELECT COUNT(*) price_mismatches, COALESCE(SUM(p.tax),0) tax
   FROM alokasi_pembelian p JOIN bukti_penerimaan_barang r ON r.doc_id=p.receipt_id JOIN rincian_pengadaan l ON l.id=r.po_line
   WHERE p.invoice_id=? AND (p.price<>l.price OR p.tax>0)`,
			[key],
		);
		if (Number(discrepancy.price_mismatches) > 0 && b.acceptVariance !== true)
			fail(
				422,
				"Konfirmasi selisih harga atau pajak invoice sebelum menyetujui.",
			);
	}
	if (d.kind === "PR" || d.kind === "PO") {
		const lines = await db.query(
			"SELECT * FROM rincian_pengadaan WHERE doc_id=? ORDER BY parent_line,id",
			[key],
		);
		let delta = 0n;
		for (const l of lines) {
			const q = qty(l.qty),
				value = multiply(q, cents(l.price));
			if (!value) fail(422, "Nilai baris terlalu kecil.");
			delta += value;
			if (d.kind === "PO") {
				const [quote] = await db.query(
					"SELECT * FROM rincian_pengadaan WHERE id=? FOR UPDATE",
					[l.parent_line],
				);
				const [pr] = await db.query(
					"SELECT * FROM rincian_pengadaan WHERE id=? FOR UPDATE",
					[quote.parent_line],
				);
				const used = qty(pr.used_qty, true),
					total = qty(pr.qty);
				if (q + used > total || q + qty(quote.used_qty, true) > qty(quote.qty))
					fail(409, "Porsi PR atau penawaran telah terikat PO.");
				delta -= slice(multiply(total, cents(pr.price)), used, q, total);
				for (const source of [pr.id, quote.id])
					await db.query(
						"UPDATE rincian_pengadaan SET used_qty=used_qty+? WHERE id=?",
						[l.qty, source],
					);
			}
		}
		if (delta !== 0n) await budgetChange(db, d.budget_id, delta);
	}
	return change(
		db,
		a,
		d,
		"approved",
		"approve",
		b.acceptVariance === true && d.kind === "INV"
			? `${reason} (selisih harga/pajak dikonfirmasi)`
			: reason,
	);
}
