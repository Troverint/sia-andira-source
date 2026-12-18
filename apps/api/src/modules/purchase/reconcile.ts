import type { PoolConnection } from "mariadb";

/** Runs under the same period lock acquired by posting and by close. */
export async function periodHasPurchaseDifferences(
	db: PoolConnection,
	month: string,
) {
	const rows = await db.query(
		`
 WITH events AS (
  SELECT e.id,p.id doc_id,p.kind FROM purchase_documents p JOIN posting_events e ON e.purchase_id=p.id
  WHERE p.effective_date>=CONCAT(?,'-01') AND p.effective_date<DATE_ADD(CONCAT(?,'-01'), INTERVAL 1 MONTH)
 ),
 ledger AS (
  SELECT j.event_id, SUM(l.debit) debit, SUM(l.credit) credit,
    SUM(CASE m.code WHEN '1101' THEN l.debit-l.credit ELSE 0 END) inventory,
    SUM(CASE m.code WHEN '2102' THEN l.debit-l.credit ELSE 0 END) grni,
    SUM(CASE m.code WHEN '2101' THEN l.debit-l.credit ELSE 0 END) payable,
    SUM(CASE m.code WHEN '1192' THEN l.debit-l.credit ELSE 0 END) vendor_claim
  FROM events e JOIN journal_entries j ON j.event_id=e.id JOIN journal_lines l ON l.journal_id=j.id
  JOIN master_records m ON m.id=l.account_id GROUP BY j.event_id
 ),
 billed AS (
  SELECT l.invoice_id,SUM(l.basis) basis,SUM(l.net+l.tax) total FROM purchase_allocations l
  JOIN events e ON e.doc_id=l.invoice_id GROUP BY l.invoice_id
 )
 SELECT e.id FROM events e
 LEFT JOIN ledger j ON j.event_id=e.id
 LEFT JOIN stock_movements s ON s.event_id=e.id
 LEFT JOIN open_items o ON o.event_id=e.id AND o.kind='AP' AND o.source_line=1
 LEFT JOIN purchase_receipts b ON b.doc_id=e.doc_id
 LEFT JOIN billed i ON i.invoice_id=e.doc_id
 LEFT JOIN purchase_returns r ON r.doc_id=e.doc_id
 LEFT JOIN vendor_credits c ON c.event_id=e.id
 WHERE COALESCE(j.debit,0)<>COALESCE(j.credit,0) OR
 (e.kind='BPB' AND (
   b.doc_id IS NULL OR (b.accepted=0 AND (s.event_id IS NOT NULL OR j.event_id IS NOT NULL))
   OR (b.accepted>0 AND (s.event_id IS NULL OR j.event_id IS NULL OR s.qty<>b.accepted OR s.amount<>b.accrual OR j.inventory<>b.accrual OR j.grni<>-b.accrual))
   OR o.id IS NOT NULL))
 OR (e.kind='INV' AND (s.event_id IS NOT NULL OR i.invoice_id IS NULL OR j.event_id IS NULL OR o.id IS NULL
   OR o.original_amount<>i.total OR j.payable<>-i.total OR j.grni<>i.basis OR j.inventory<>0))
 OR (e.kind='RET' AND (s.event_id IS NULL OR r.doc_id IS NULL OR s.qty<>-r.qty OR COALESCE(j.inventory,0)<>s.amount
   OR (r.allocation_id IS NULL AND COALESCE(j.grni,0)<>-s.amount)
   OR (r.allocation_id IS NOT NULL AND COALESCE(j.grni,0)<>0)
   OR COALESCE(j.vendor_claim,0)<>COALESCE(c.amount,0)))
 LIMIT 1`,
		[month, month],
	);
	return rows.length > 0;
}
