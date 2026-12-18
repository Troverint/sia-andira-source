import { postedAllocations } from "../m3/payroll-read-model.ts";
import { fail, id, str, type Actor } from "../../core/foundation.ts";
import {
	date,
	cents,
	decimal,
	qty,
	slice,
	type DB,
	type Input,
} from "../purchase/common.ts";
import { addLeg, writeJournal } from "../m3/shared.ts";
import { action, batch, dispositionLot, move, payroll } from "./shared.ts";
import { repriceIssues } from "../inventory/product-pools.ts";
import { checkBatchDate } from "./chronology.ts";
type Adjustment = {
	day: string;
	event: number;
	action: number;
	line: number;
	legs: Map<string, bigint>;
	items: Set<number>;
};
async function allocate(
	db: DB,
	a: Actor,
	k: number,
	total: bigint,
	ctx: Adjustment,
	path: Set<number>,
) {
	if (path.has(k)) fail(409, "Siklus biaya olah ulang memerlukan pemeriksaan.");
	await checkBatchDate(db, k, ctx.day);
	const trail = new Set(path).add(k);
	const outs = await db.query(
		"SELECT * FROM production_outputs WHERE batch_id=? ORDER BY id FOR UPDATE",
		[k],
	);
	const mass = outs.reduce(
		(sum: bigint, o: { qty: string }) => sum + qty(o.qty, true),
		0n,
	);
	let before = 0n;
	for (const o of outs) {
		const q = qty(o.qty, true),
			v = slice(total, before, q, mass),
			old = cents(o.amount, true);
		before += q;
		if (old === v) continue;
		await db.query(
			"INSERT INTO production_cost_versions VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE final_amount=VALUES(final_amount)",
			[ctx.action, o.id, decimal(old), decimal(v)],
		);
		await db.query("UPDATE production_outputs SET amount=? WHERE id=?", [
			decimal(v),
			o.id,
		]);
		const dispositions = await db.query(
			"SELECT * FROM production_actions WHERE output_id=? AND kind<>'hold' ORDER BY id",
			[o.id],
		);
		let used = 0n;
		for (const t of dispositions) {
			const quantity = qty(t.quantity),
				prior = slice(old, used, quantity, q),
				now = slice(v, used, quantity, q),
				delta = now - prior;
			used += quantity;
			if (!delta) continue;
			await db.query(
				"INSERT INTO disposition_cost_changes VALUES(?,?,?) ON DUPLICATE KEY UPDATE delta=delta+VALUES(delta)",
				[ctx.action, t.id, decimal(delta)],
			);
			if (t.kind === "rework") {
				const inputs = await db.query(
					"SELECT i.* FROM production_inputs i JOIN production_actions x ON x.batch_id=i.batch_id AND x.kind='process' WHERE i.rework_id=? ORDER BY x.id,i.sequence FOR UPDATE",
					[t.id],
				);
				let usedInput = 0n;
				for (const i of inputs) {
					const iq = qty(i.qty),
						next = slice(now, usedInput, iq, quantity),
						diff = next - cents(i.amount, true);
					usedInput += iq;
					if (!diff) continue;
					const child = await batch(db, a, i.batch_id);
					await db.query(
						"UPDATE production_inputs SET amount=? WHERE batch_id=? AND sequence=?",
						[decimal(next), child.id, i.sequence],
					);
					const material = cents(child.material, true) + diff;
					await db.query(
						"UPDATE production_batches SET material=?,version=version+1,state=IF(state IN ('approved','submitted','final'),'returned',state) WHERE id=?",
						[decimal(material), child.id],
					);
					await allocate(
						db,
						a,
						child.id,
						material + cents(child.overhead, true) + cents(child.labor, true),
						ctx,
						trail,
					);
				}
			} else {
				const sale = t.kind !== "scrap";
				if (sale) {
					const [m] = await db.query(
						"SELECT location_id FROM stock_movements m JOIN posting_events e ON e.id=m.event_id WHERE e.production_id=? AND line_no=2",
						[t.id],
					);
					await move(
						db,
						ctx.event,
						++ctx.line,
						o.item_id,
						m.location_id,
						dispositionLot(t.id),
						0n,
						delta,
						true,
					);
					ctx.items.add(o.item_id);
				}
				addLeg(ctx.legs, sale ? "1101" : "5301", delta);
				addLeg(ctx.legs, "1312", -delta);
			}
		}
	}
}
export async function review(db: DB, a: Actor, b: Input, kind: string) {
	const k = id(b.batchId),
		d = await batch(db, a, k),
		day = date(b.date);
	if (day < d.business_day) fail(422, "Tanggal laporan mendahului produksi.");
	str(b.note, 200);
	return action(db, a, kind, b, day, { batch: k }, async (x, e) => {
		if (kind === "submit") {
			if (!["processed", "returned", "final"].includes(d.state))
				fail(409, "Laporan belum dapat diajukan.");
			const labor = await payroll(db, k, day),
				oh = cents(b.overhead, true);
			if (
				d.state === "final" &&
				labor === cents(d.labor, true) &&
				oh === cents(d.overhead, true)
			)
				fail(409, "Biaya final belum berubah.");
			await db.query(
				"UPDATE production_batches SET state='submitted',proposed_labor=?,proposed_overhead=?,submitted_by=?,version=version+1 WHERE id=?",
				[decimal(labor), decimal(oh), a.id, k],
			);
			const outputs = await db.query(
				"SELECT id,item_id,qty FROM production_outputs WHERE batch_id=? ORDER BY id",
				[k],
			);
			const sources = await db.query(
				`SELECT a.line_id,a.sequence,a.correction_id,a.amount FROM ${postedAllocations} a WHERE a.batch_id=? AND a.posting_date<=? ORDER BY a.line_id,a.sequence,a.correction_id`,
				[k, day],
			);
			await db.query(
				"INSERT INTO production_review_basis VALUES(?,?,?,?,?,?,?)",
				[
					x,
					d.material,
					decimal(labor),
					decimal(oh),
					"output_weight",
					JSON.stringify(outputs),
					JSON.stringify(sources),
				],
			);
			return;
		}
		if (kind === "approve" || kind === "return") {
			if (
				!(
					d.state === "submitted" ||
					(kind === "return" && d.state === "approved")
				) ||
				a.id === d.submitted_by
			)
				fail(409, "Laporan memerlukan tinjauan independen.");
			await db.query(
				"UPDATE production_batches SET state=?,version=version+1 WHERE id=?",
				[kind === "approve" ? "approved" : "returned", k],
			);
			return;
		}
		if (d.state !== "approved") fail(409, "Laporan perlu disetujui manajer.");

		const [late] = await db.query(
			"SELECT id FROM production_actions WHERE batch_id=? AND day>? LIMIT 1",
			[k, day],
		);
		if (late) fail(409, "Tanggal final sebelum transaksi batch.");
		const labor = await payroll(db, k, day),
			oh = cents(d.proposed_overhead, true);
		if (labor !== cents(d.proposed_labor, true))
			fail(409, "Alokasi payroll berubah. Kembalikan laporan untuk ditinjau.");
		const dl = labor - cents(d.labor, true),
			dh = oh - cents(d.overhead, true);
		const ctx: Adjustment = {
			day,
			action: x,
			event: e,
			line: 0,
			legs: new Map(),
			items: new Set(),
		};
		addLeg(ctx.legs, "1312", dl + dh);
		addLeg(ctx.legs, "1311", -dl);
		addLeg(ctx.legs, "5203", -dh);
		await allocate(
			db,
			a,
			k,
			cents(d.material, true) + labor + oh,
			ctx,
			new Set(),
		);
		for (const item of ctx.items) await repriceIssues(db, item, ctx);
		if ([...ctx.legs.values()].some((v) => v !== 0n))
			await writeJournal(db, a.unit, e, day, ctx.legs);
		await db.query(
			"UPDATE production_batches SET state='final',labor=?,overhead=?,version=version+1 WHERE id=?",
			[decimal(labor), decimal(oh), k],
		);
	});
}
