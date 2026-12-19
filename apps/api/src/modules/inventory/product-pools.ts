import { fail } from "../../core/foundation.ts";
import { qty, decimal, type DB } from "../purchase/common.ts";
import { addLeg } from "../m3/shared.ts";
import { move, signed } from "../production/shared.ts";
import { replay, type CostStep } from "./valuation.ts";
// All locations owned by this unit share one cost pool per product master.
// Movement order is stable across releases, legacy opening balances and future dispatches.
async function history(db: DB, item: number) {
	const ms = await db.query(
		`SELECT m.event_id,m.qty,m.amount,sd.kind sale_kind,x.id disposition,x.kind,COALESCE(dc.delta,0) revision,
 f.id flow,f.source_id,f.kind flow_kind,f.amount+COALESCE(fc.delta,0) booked,m.location_id,m.lot
 FROM mutasi_persediaan m JOIN data_induk loc ON loc.id=m.location_id JOIN pencatatan_transaksi e ON e.id=m.event_id
 LEFT JOIN dokumen_penjualan sd ON sd.id=e.sale_id LEFT JOIN tindakan_produksi x ON x.id=e.production_id
 LEFT JOIN (SELECT disposition_id,SUM(delta) delta FROM perubahan_biaya_disposisi GROUP BY disposition_id) dc ON dc.disposition_id=x.id
 LEFT JOIN aliran_biaya_produk f ON f.event_id=e.id AND f.item_id=m.item_id AND f.lot=m.lot AND f.location_id=m.location_id
 LEFT JOIN (SELECT flow_id,SUM(delta) delta FROM penyesuaian_aliran_biaya_produk GROUP BY flow_id) fc ON fc.flow_id=f.id
 WHERE NOT EXISTS (SELECT 1 FROM mutasi_pengiriman t WHERE t.event_id=m.event_id AND t.line_no=m.line_no) AND m.item_id=? AND loc.code NOT IN ('KAR','ULANG') AND m.qty<>0 ORDER BY m.event_id,m.line_no`,
		[item],
	);
	const ids = new Map<number, number>();
	const steps: CostStep[] = ms.map(
		(
			m: {
				qty: string;
				amount: string;
				revision: string;
				flow: number;
				source_id: number;
				flow_kind: "issue" | "return";
			},
			i: number,
		) => {
			const q = m.qty.startsWith("-") ? -qty(m.qty.slice(1)) : qty(m.qty),
				v = signed(m.amount);
			if (m.flow) ids.set(m.flow, i + 1);
			return {
				id: i + 1,
				item,
				kind: m.flow_kind ?? (q > 0n ? "receipt" : "fixedIssue"),
				qty: q > 0n ? q : -q,
				amount: q > 0n ? v + signed(m.revision) : -v,
				source: ids.get(m.source_id),
			};
		},
	);
	return { ms, steps, ids };
}
export async function productPool(db: DB, item: number) {
	const { steps } = await history(db, item);
	return replay(steps).pools.get(item) ?? { qty: 0n, value: 0n };
}
// Called inside the source document's posting transaction. The caller owns its GL and event.
export async function postProductFlow(
	db: DB,
	event: number,
	line: number,
	item: number,
	loc: number,
	lot: string,
	q: bigint,
	source?: number,
) {
	if (q <= 0n) fail(422, "Kuantitas produk harus positif.");
	const [master] = await db.query(
		"SELECT code FROM data_induk WHERE id=? FOR UPDATE",
		[item],
	);
	if (!master || !["CPO", "PK"].includes(master.code))
		fail(422, "Item bukan produk pabrik.");
	const [location] = await db.query(
		"SELECT l.id FROM data_induk l JOIN data_induk i ON i.unit_code=l.unit_code WHERE i.id=? AND l.id=? AND l.kind='location' AND l.code NOT IN ('KAR','ULANG')",
		[item, loc],
	);
	if (!location) fail(422, "Lokasi jual tidak sesuai.");
	const { steps, ids } = await history(db, item),
		kind = source ? "return" : "issue";
	if (source && !ids.has(source))
		fail(422, "Biaya pengiriman asal tidak ditemukan.");
	const step: CostStep = {
		id: steps.length + 1,
		item,
		kind,
		qty: q,
		source: source ? ids.get(source) : undefined,
	};
	const value = replay([...steps, step]).costs.get(step.id);
	if (value === undefined) fail(409, "Biaya sumber tidak ditemukan.");
	const result = await db.query(
		"INSERT INTO aliran_biaya_produk(event_id,item_id,location_id,lot,kind,source_id,qty,amount) VALUES(?,?,?,?,?,?,?,?)",
		[
			event,
			item,
			loc,
			lot,
			kind,
			source ?? null,
			decimal(q, 3),
			decimal(value),
		],
	);
	const sign = source ? 1n : -1n;
	await move(db, event, line, item, loc, lot, sign * q, sign * value, true);
	return { id: Number(result.insertId), value };
}
export async function repriceIssues(
	db: DB,
	item: number,
	ctx: {
		day: string;
		action: number;
		event: number;
		line: number;
		legs: Map<string, bigint>;
	},
) {
	const { ms, steps } = await history(db, item),
		{ costs } = replay(steps);
	for (const [i, m] of ms.entries()) {
		if (!m.flow) continue;
		const updated = costs.get(i + 1);
		if (updated === undefined) fail(409, "Urutan valuasi tidak ditemukan.");
		const diff = updated - signed(m.booked);
		if (!diff) continue;
		const [later] = await db.query(
			"SELECT id FROM jurnal WHERE event_id=? AND effective_date>? LIMIT 1",
			[m.event_id, ctx.day],
		);
		if (later)
			fail(409, "Tanggal penyesuaian mendahului transaksi HPP terdampak.");
		const sign = m.flow_kind === "issue" ? 1n : -1n;
		await db.query("INSERT INTO penyesuaian_aliran_biaya_produk VALUES(?,?,?)", [
			ctx.action,
			m.flow,
			decimal(diff),
		]);
		await move(
			db,
			ctx.event,
			++ctx.line,
			item,
			m.location_id,
			m.lot,
			0n,
			-sign * diff,
			true,
		);
		addLeg(
			ctx.legs,
			["dispute", "return-qc"].includes(m.sale_kind) &&
				m.flow_kind === "issue" &&
				!(
					await db.query("SELECT id FROM pengalihan_kendali WHERE flow_id=?", [
						m.flow,
					])
				).length
				? "5301"
				: "5302",
			sign * diff,
		);
		addLeg(ctx.legs, "1101", -sign * diff);
	}
}
