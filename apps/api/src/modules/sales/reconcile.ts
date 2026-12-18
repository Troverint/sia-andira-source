import type { DB } from "../purchase/common.ts";
export async function salesDifferences(db: DB, month: string) {
	const rows = await db.query(
		`WITH docs AS (SELECT d.*,e.id event FROM sales_documents d JOIN posting_events e ON e.sale_id=d.id WHERE DATE_FORMAT(d.day,'%Y-%m')=?),
 gl AS (SELECT e.id,SUM(l.debit-l.credit) imbalance,SUM(IF(m.code='1101',l.debit-l.credit,0)) stock,SUM(IF(m.code='1121',l.debit-l.credit,0)) ar,SUM(IF(m.code='4101',l.credit-l.debit,0)) revenue,
 SUM(IF(m.code='5302',l.debit-l.credit,0)) cogs,SUM(IF(m.code='5301',l.debit-l.credit,0)) loss,
 SUM(IF(m.code='1122',l.debit-l.credit,0)) unbilled,SUM(IF(m.code='1123',l.debit-l.credit,0)) conditional_asset,SUM(IF(m.code='2304',l.credit-l.debit,0)) advance_bill,
 SUM(IF(m.code='2305',l.credit-l.debit,0)) tax,SUM(IF(m.code='4102',l.debit-l.credit,0)) allowance,
 SUM(IF(m.code='2301',l.credit-l.debit,0)) unidentified,SUM(IF(m.code='1119',l.credit-l.debit,0)) refund_clearing,
 SUM(IF(m.code='2302',l.credit-l.debit,0)) dp,SUM(IF(m.code='2303',l.credit-l.debit,0)) credit
 FROM docs d JOIN posting_events e ON e.id=d.event JOIN journal_entries j ON j.event_id=e.id JOIN journal_lines l ON l.journal_id=j.id JOIN master_records m ON m.id=l.account_id GROUP BY e.id)
 SELECT d.id FROM docs d LEFT JOIN gl ON gl.id=d.event LEFT JOIN sales_controls c ON c.id=d.id
 LEFT JOIN sales_shipments sh ON sh.id=c.shipment_id LEFT JOIN sales_reservations res ON res.id=sh.reservation_id LEFT JOIN sales_lines ln ON ln.id=res.line_id LEFT JOIN sales_contracts k ON k.id=ln.contract_id
 LEFT JOIN sales_credit_notes n ON n.approved_doc=d.id LEFT JOIN sales_invoices i ON i.id=d.id
 LEFT JOIN product_cost_flows f ON f.event_id=d.event
 LEFT JOIN sales_refunds refund ON d.kind='refund-pay' AND refund.id=CAST(JSON_VALUE(d.details,'$.refundId') AS UNSIGNED)
 LEFT JOIN bank_transactions rb ON rb.id=refund.paid_tx
 LEFT JOIN sales_funds incoming ON incoming.id=d.id AND incoming.bank_tx_id IS NOT NULL
 LEFT JOIN (SELECT il.invoice_id,SUM(IF(il.control_id IS NULL,il.net,0)) advance_bill,
 SUM(IF(il.control_id IS NOT NULL AND k.billing_right='conditional',il.net,0)) conditional_asset,
 SUM(IF(il.control_id IS NOT NULL AND k.billing_right<>'conditional',il.net,0)) unbilled
 FROM sales_invoice_lines il JOIN sales_lines l ON l.id=il.line_id JOIN sales_contracts k ON k.id=l.contract_id GROUP BY il.invoice_id) inv ON inv.invoice_id=d.id
 WHERE COALESCE(gl.tax,0)<>COALESCE(i.tax,0)-COALESCE(n.tax,0) OR COALESCE(gl.allowance,0)<>COALESCE(n.net,0)
 OR COALESCE(gl.advance_bill,0)<>COALESCE(inv.advance_bill,0)-COALESCE(c.pre_net,0)
 OR COALESCE(gl.conditional_asset,0)<>IF(k.billing_right='conditional',c.net-c.pre_net,0)-COALESCE(inv.conditional_asset,0)
 OR COALESCE(gl.unbilled,0)<>IF(k.billing_right<>'conditional',c.net-c.pre_net,0)-COALESCE(inv.unbilled,0)
 OR COALESCE(gl.cogs,0)<>CASE WHEN c.id IS NOT NULL THEN f.amount WHEN f.kind='return' THEN -f.amount ELSE 0 END
 OR COALESCE(gl.loss,0)<>IF(f.kind='issue' AND c.id IS NULL,f.amount,0)
 OR COALESCE(gl.unidentified,0)<>(SELECT COALESCE(SUM(t.delta),0) FROM sales_fund_changes t JOIN sales_funds sf ON sf.id=t.fund_id WHERE t.doc_id=d.id AND sf.kind='unknown')-COALESCE(incoming.amount,0)
 OR (d.kind='refund-pay' AND (rb.id IS NULL OR rb.direction<>'refund' OR rb.amount<>refund.amount OR rb.bank_id<>refund.bank_id OR rb.destination<>refund.destination OR rb.posting_date<>d.day))
 OR COALESCE(gl.refund_clearing,0)<>COALESCE(refund.amount,0)
 OR COALESCE(gl.imbalance,0)<>0 OR COALESCE(gl.revenue,0)<>COALESCE(c.net,0)
 OR COALESCE(gl.stock,0)<>(SELECT COALESCE(SUM(s.amount),0) FROM stock_movements s WHERE s.event_id=d.event)
 OR COALESCE(gl.ar,0)<>(SELECT COALESCE(SUM(delta),0) FROM sales_ar_changes WHERE doc_id=d.id)
 OR COALESCE(gl.dp,0)<>(SELECT COALESCE(SUM(t.delta),0) FROM sales_fund_changes t JOIN sales_funds f ON f.id=t.fund_id WHERE t.doc_id=d.id AND f.kind='deposit')
 OR COALESCE(gl.credit,0)<>(SELECT COALESCE(SUM(t.delta),0) FROM sales_fund_changes t JOIN sales_funds f ON f.id=t.fund_id WHERE t.doc_id=d.id AND f.kind='credit')
 OR EXISTS(SELECT 1 FROM sales_shipments s JOIN sales_reservations r ON r.id=s.reservation_id JOIN master_records m ON m.unit_code=d.unit_code AND m.kind='location' AND m.code='TRANSIT' LEFT JOIN stock_balances b ON b.item_id=r.item_id AND b.location_id=m.id AND b.lot=CONCAT('SJ-',s.id) WHERE s.id=d.id AND COALESCE(b.qty,0)<>s.pending+s.disputed)
 OR EXISTS(SELECT 1 FROM sales_returns r JOIN master_records m ON m.unit_code=d.unit_code AND m.kind='location' AND m.code='RET-Q' LEFT JOIN stock_balances b ON b.item_id=r.item_id AND b.location_id=m.id AND b.lot=CONCAT('RET-',r.id) WHERE r.id=d.id AND COALESCE(b.qty,0)<>r.remaining)
 OR EXISTS(SELECT 1 FROM sales_invoices i JOIN open_items o ON o.id=i.open_item_id WHERE i.id=d.id AND o.outstanding_amount<>(SELECT SUM(t.delta) FROM sales_ar_changes t WHERE t.invoice_id=i.id))
 OR EXISTS(SELECT 1 FROM sales_funds f LEFT JOIN bank_transactions b ON b.id=f.bank_tx_id WHERE f.id=d.id AND (f.remaining<>(SELECT SUM(t.delta) FROM sales_fund_changes t WHERE t.fund_id=f.id) OR (f.bank_tx_id IS NOT NULL AND (b.direction<>'in' OR b.amount<>f.amount))))
 LIMIT 1`,
		[month],
	);
	return rows.length > 0;
}
