import type { DB } from "../purchase/common.ts";
export async function ppeDifferences(db: DB, month: string) {
	const rows = await db.query(
		`SELECT r.id FROM hr_history h JOIN hr_records r ON r.id=h.record_id
 LEFT JOIN posting_events e ON e.hr_issue_id=r.id
 LEFT JOIN stock_movements m ON m.event_id=e.id AND m.line_no=1
 LEFT JOIN journal_entries j ON j.event_id=e.id
 WHERE h.action='issue' AND h.day>=CONCAT(?,'-01') AND h.day<DATE_ADD(CONCAT(?,'-01'),INTERVAL 1 MONTH)
 AND (e.id IS NULL OR m.event_id IS NULL OR m.qty<>-CAST(JSON_VALUE(r.details,'$.quantity') AS DECIMAL(18,3))
 OR m.item_id<>JSON_VALUE(r.details,'$.itemId') OR m.location_id<>JSON_VALUE(r.details,'$.locationId') OR m.lot<>JSON_VALUE(r.details,'$.lot')
 OR (SELECT COUNT(*) FROM stock_movements WHERE event_id=e.id)<>1
 OR (m.amount<>0 AND (j.id IS NULL OR j.effective_date<>h.day
 OR COALESCE((SELECT SUM(l.debit-l.credit) FROM journal_lines l JOIN master_records a ON a.id=l.account_id WHERE l.journal_id=j.id AND a.code='5204'),0)<>-m.amount
 OR COALESCE((SELECT SUM(l.credit-l.debit) FROM journal_lines l JOIN master_records a ON a.id=l.account_id WHERE l.journal_id=j.id AND a.code='1101'),0)<>-m.amount)))
 LIMIT 1`,
		[month, month],
	);
	return rows.length > 0;
}
