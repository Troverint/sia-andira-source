export const correctionTotals = `LEFT JOIN (SELECT line_id,SUM(cost_delta) cost,SUM(tax_delta) tax,SUM(claim_delta) claim
 FROM payroll_corrections WHERE state='posted' GROUP BY line_id) ct ON ct.line_id=l.id`;
export const correctedAmounts = `l.gross+COALESCE(ct.cost,0) corrected_gross,l.withholding+COALESCE(ct.tax,0) corrected_withholding,
 l.take_home+COALESCE(ct.cost,0)-COALESCE(ct.tax,0) corrected_net,COALESCE(ct.claim,0.00) employee_receivable`;
export const postedAllocations = `(SELECT a.line_id,a.sequence,a.category,a.batch_id,a.center_id,a.hours,a.amount,r.posting_date,r.unit_code,0 correction_id FROM payroll_allocations a
 JOIN payroll_lines l ON l.id=a.line_id JOIN payroll_runs r ON r.id=l.run_id WHERE r.state='posted'
 UNION ALL SELECT a.line_id,a.sequence,a.category,a.batch_id,a.center_id,0,c.cost_delta,c.posting_date,r.unit_code,c.id
 FROM payroll_corrections c JOIN payroll_runs r ON r.id=c.run_id JOIN payroll_allocations a ON a.line_id=c.line_id AND a.sequence=c.sequence
 WHERE c.state='posted' AND c.cost_delta<>0)`;
