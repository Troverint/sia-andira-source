import type { DB } from "../purchase/common.ts";
// The period row is locked by the caller. Compare independently recorded movement and GL effects per event.
export async function productionDifferences(db: DB, month: string) {
	const rows = await db.query(
		`WITH events AS (
 SELECT a.kind,a.quantity,a.amount,a.id source,e.id FROM production_actions a LEFT JOIN posting_events e ON e.production_id=a.id
 WHERE a.day>=CONCAT(?,'-01') AND a.day<DATE_ADD(CONCAT(?,'-01'),INTERVAL 1 MONTH)
 ), moves AS (
 SELECT m.event_id,SUM(m.amount) inventory,SUM(m.qty) qty,COUNT(*) n,
 SUM(CASE WHEN m.line_no=1 THEN m.qty ELSE 0 END) first_qty
 FROM stock_movements m JOIN events e ON e.id=m.event_id GROUP BY m.event_id
 ), books AS (
 SELECT j.event_id,SUM(l.debit-l.credit) imbalance,SUM(IF(a.code='1101',l.debit-l.credit,0)) inventory
 FROM journal_entries j JOIN events e ON e.id=j.event_id JOIN journal_lines l ON l.journal_id=j.id JOIN master_records a ON a.id=l.account_id GROUP BY j.event_id
 )
 SELECT e.source FROM events e LEFT JOIN moves m ON m.event_id=e.id LEFT JOIN books b ON b.event_id=e.id
 WHERE e.id IS NULL OR COALESCE(b.imbalance,0)<>0 OR COALESCE(m.inventory,0)<>COALESCE(b.inventory,0)
 OR (e.kind='internal' AND (COALESCE(m.qty,0)<>e.quantity OR COALESCE(m.inventory,0)<>e.amount OR NOT EXISTS(SELECT 1 FROM tbs_receipt_claims c WHERE c.event_id=e.id)))
 OR (e.kind IN ('release','downgrade','rework') AND (COALESCE(m.n,0)<>2 OR m.qty<>0 OR m.first_qty<>-e.quantity))
 OR (e.kind='scrap' AND COALESCE(m.qty,0)<>-e.quantity)
 OR (e.kind='finalize' AND EXISTS(SELECT 1 FROM stock_movements s WHERE s.event_id=e.id AND s.qty<>0))
 OR (e.kind IN ('hold','submit','approve','return') AND (m.event_id IS NOT NULL OR b.event_id IS NOT NULL))
 LIMIT 1`,
		[month, month],
	);
	return rows.length > 0;
}
