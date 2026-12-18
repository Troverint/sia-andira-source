import type { PoolConnection } from "mariadb";

export async function m3PeriodHasDifferences(
	db: PoolConnection,
	month: string,
) {
	const issues = await db.query(
		`
 WITH journal AS (
  SELECT j.event_id,SUM(l.debit-l.credit) net,
   SUM(CASE m.code WHEN '1111' THEN l.debit-l.credit ELSE 0 END) bank,
   SUM(IF(m.code='2301',l.credit-l.debit,0)) unidentified,
   SUM(CASE m.code WHEN '1119' THEN l.debit-l.credit ELSE 0 END) clearing,
   SUM(IF(m.code='1131',l.debit-l.credit,0)) claim,
   SUM(CASE m.code WHEN '2201' THEN l.credit-l.debit ELSE 0 END) salary,
   SUM(CASE m.code WHEN '2202' THEN l.credit-l.debit ELSE 0 END) deduction,
   SUM(CASE WHEN m.code IN ('1311','5201','5202') THEN l.debit-l.credit ELSE 0 END) cost,
   SUM(CASE WHEN m.code IN ('2101','2201','2202') THEN l.debit-l.credit ELSE 0 END) paid
  FROM journal_entries j JOIN journal_lines l ON l.journal_id=j.id JOIN master_records m ON m.id=l.account_id
  WHERE j.effective_date>=CONCAT(?,'-01') AND j.effective_date<DATE_ADD(CONCAT(?,'-01'),INTERVAL 1 MONTH)
  GROUP BY j.event_id
 ),
 payroll AS (
  SELECT run_id,SUM(gross) gross,SUM(take_home) salary,SUM(withholding) deduction FROM payroll_lines GROUP BY run_id
 ),
 liability AS (
  SELECT event_id,SUM(CASE kind WHEN 'SALARY' THEN original_amount ELSE 0 END) salary,
   SUM(CASE kind WHEN 'DEDUCTION' THEN original_amount ELSE 0 END) deduction FROM open_items GROUP BY event_id
 )
 SELECT e.id FROM posting_events e
 LEFT JOIN payroll_corrections c ON c.id=e.correction_id LEFT JOIN payroll_runs r ON r.id=e.payroll_id LEFT JOIN payroll p ON p.run_id=r.id
 LEFT JOIN bank_transactions b ON b.id=e.bank_tx_id
 LEFT JOIN payment_settlements s ON s.id=e.settlement_id LEFT JOIN bank_transactions x ON x.id=s.bank_tx_id
 LEFT JOIN journal j ON j.event_id=e.id LEFT JOIN liability o ON o.event_id=e.id
 WHERE DATE_FORMAT(COALESCE(c.posting_date,r.posting_date,b.posting_date,s.posting_date,x.posting_date),'%Y-%m')=? AND
 (j.event_id IS NULL OR j.net<>0
  OR (c.id IS NOT NULL AND (c.state<>'posted' OR j.cost<>c.cost_delta OR j.salary<>c.salary_delta OR j.claim<>c.claim_delta OR j.deduction<>c.tax_delta))
  OR (r.id IS NOT NULL AND (j.cost<>p.gross OR j.salary<>p.salary OR j.deduction<>p.deduction OR COALESCE(o.salary,0)<>p.salary OR COALESCE(o.deduction,0)<>p.deduction))
  OR (b.id IS NOT NULL AND (j.bank<>IF(b.direction IN ('out','refund'),-b.amount,b.amount) OR j.unidentified<>IF(b.direction='in',b.amount,0) OR j.clearing<>IF(b.direction IN ('out','refund'),b.amount,0)))
  OR (s.id IS NOT NULL AND (j.clearing<>-s.amount OR j.paid<>s.amount OR j.bank<>0)))
 LIMIT 1`,
		[month, month, month],
	);
	if (issues.length) return true;
	const differences = await db.query(
		`SELECT c.id FROM payroll_corrections c
 LEFT JOIN posting_events e ON e.correction_id=c.id
 JOIN posting_events origin ON origin.payroll_id=c.run_id
 WHERE c.state='posted' AND c.posting_date>=CONCAT(?,'-01') AND c.posting_date<DATE_ADD(CONCAT(?,'-01'), INTERVAL 1 MONTH)
 AND (e.id IS NULL OR EXISTS(
 SELECT 1 FROM open_items o WHERE o.event_id=origin.id AND o.source_line=c.line_id AND o.kind IN ('SALARY','DEDUCTION') AND (
 o.adjustment_amount<>(SELECT SUM(IF(o.kind='SALARY',p.salary_delta,p.tax_delta)) FROM payroll_corrections p WHERE p.line_id=c.line_id AND p.state='posted')
 OR o.outstanding_amount<>o.original_amount+o.adjustment_amount-(SELECT COALESCE(SUM(s.amount),0) FROM payment_settlements s WHERE s.open_item_id=o.id)
 ))) LIMIT 1`,
		[month, month],
	);
	return differences.length > 0;
}
