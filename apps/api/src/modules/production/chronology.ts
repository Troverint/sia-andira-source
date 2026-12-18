import { fail } from "../../core/foundation.ts";
import type { DB } from "../purchase/common.ts";
// A lot's current quantity and cost can only be used after its last effective movement.
export async function checkLotDate(
	db: DB,
	item: number,
	loc: number,
	lot: string,
	day: string,
) {
	const [later] = await db.query(
		`SELECT m.event_id FROM stock_movements m JOIN posting_events e ON e.id=m.event_id
 LEFT JOIN production_actions x ON x.id=e.production_id LEFT JOIN journal_entries j ON j.event_id=e.id
 LEFT JOIN sales_documents sd ON sd.id=e.sale_id WHERE m.item_id=? AND m.location_id=? AND m.lot=? AND COALESCE(sd.day,x.day,j.effective_date)>? LIMIT 1`,
		[item, loc, lot, day],
	);
	if (later)
		fail(409, "Tanggal mendahului mutasi yang sudah tercatat pada lot ini.");
}
export async function checkBatchDate(db: DB, batch: number, day: string) {
	const [later] = await db.query(
		`SELECT 1 FROM production_actions WHERE batch_id=? AND day>?
 UNION ALL SELECT 1 FROM production_cost_versions v JOIN production_outputs o ON o.id=v.output_id JOIN production_actions x ON x.id=v.action_id WHERE o.batch_id=? AND x.day>?
 UNION ALL SELECT 1 FROM payroll_allocations a JOIN payroll_corrections c ON c.line_id=a.line_id AND c.sequence=a.sequence WHERE a.batch_id=? AND c.state='posted' AND c.cost_delta<>0 AND c.posting_date>? LIMIT 1`,
		[batch, day, batch, day, batch, day],
	);
	if (later) fail(409, "Tanggal mendahului aktivitas atau revisi biaya batch.");
}
// All entry points for receiving raw fruit use the item row as the lock for establishing lot ownership.
export async function claimRawLot(
	db: DB,
	item: number,
	loc: number,
	lot: string,
	inspection: number | null,
) {
	const [m] = await db.query(
		"SELECT code FROM master_records WHERE id=? FOR UPDATE",
		[item],
	);
	const [warehouse] = await db.query(
		"SELECT code FROM master_records WHERE id=?",
		[loc],
	);
	if (
		["TRANSIT", "RET-Q"].includes(warehouse?.code) ||
		/^(M4-[QD]|QC-S|SJ|RET)-[0-9]+$/i.test(lot.trim())
	)
		fail(
			422,
			"Lokasi atau nomor lot ini dikelola oleh proses QC dan pengiriman.",
		);
	if (m.code !== "TBS") return;
	const [conflict] = await db.query(
		`SELECT s.event_id FROM stock_movements s JOIN posting_events e ON e.id=s.event_id
 LEFT JOIN production_actions x ON x.id=e.production_id LEFT JOIN purchase_receipts p ON p.doc_id=e.purchase_id
 WHERE s.item_id=? AND s.location_id=? AND s.lot=? AND s.qty>0 AND (? IS NULL OR NOT (COALESCE(x.inspection_id,p.inspection_id) <=> ?)) LIMIT 1`,
		[item, loc, lot, inspection, inspection],
	);
	if (conflict)
		fail(
			409,
			"Lot TBS sudah dipakai penerimaan lain. Pilih nomor lot berbeda.",
		);
}
