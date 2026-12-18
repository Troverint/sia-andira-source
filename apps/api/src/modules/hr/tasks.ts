import type { Actor } from "../../core/foundation.ts";
import type { DB } from "../m3/shared.ts";
type Task = { reference: string; label: string; href: string };
export async function operationalTasks(db: DB, a: Actor): Promise<Task[]> {
	const tasks: Task[] = [];
	async function add(
		permission: string,
		label: string,
		prefix: string,
		sql: string,
		params: (string | number)[],
	) {
		if (!a.permissions.includes(permission)) return;
		const rows = await db.query(sql, params);
		for (const row of rows)
			tasks.push({ label, reference: row.reference, href: prefix + row.id });
	}
	await add(
		"approve",
		"Tinjau pengadaan",
		"?view=purchase&purchaseId=",
		"SELECT id,reference FROM purchase_documents WHERE unit_code=? AND kind IN ('PR','PO','INV','RET') AND state='submitted' AND created_by<>? ORDER BY id",
		[a.unit, a.id],
	);
	await add(
		"approve",
		"Tinjau laporan produksi",
		"?view=production&event=",
		"SELECT MAX(x.id) id,p.reference FROM production_batches b JOIN payroll_batches p ON p.id=b.id JOIN production_actions x ON x.batch_id=b.id AND x.kind='submit' WHERE p.unit_code=? AND b.state='submitted' AND b.submitted_by<>? GROUP BY b.id,p.reference ORDER BY b.id",
		[a.unit, a.id],
	);
	await add(
		"approve",
		"Tinjau pesanan penjualan",
		"?view=sales&event=",
		"SELECT o.id,d.reference FROM sales_orders o JOIN sales_documents d ON d.id=o.id WHERE d.unit_code=? AND o.approved_by IS NULL AND d.actor_id<>? ORDER BY o.id",
		[a.unit, a.id],
	);
	await add(
		"write",
		"BPB menunggu posting",
		"?view=purchase&purchaseId=",
		"SELECT id,reference FROM purchase_documents WHERE unit_code=? AND kind='BPB' AND state='submitted' ORDER BY id",
		[a.unit],
	);
	await add(
		"inspect",
		"QC menunggu hasil",
		"?view=production&outputId=",
		"SELECT o.id,CONCAT(p.reference,' / ',m.code) reference FROM production_outputs o JOIN payroll_batches p ON p.id=o.batch_id JOIN master_records m ON m.id=o.item_id WHERE p.unit_code=? AND o.processed<o.qty ORDER BY o.id",
		[a.unit],
	);
	if (
		a.permissions.includes("sales.write") ||
		a.permissions.includes("finance.write") ||
		a.permissions.includes("approve")
	) {
		await add(
			"sales.read",
			"Piutang lewat jatuh tempo",
			"?view=sales&area=invoice&event=",
			"SELECT i.id,d.reference FROM sales_invoices i JOIN sales_documents d ON i.id=d.id JOIN sales_ar_changes t ON t.invoice_id=i.id JOIN sales_documents h ON h.id=t.doc_id WHERE d.unit_code=? AND i.due<DATE(UTC_TIMESTAMP()+INTERVAL 7 HOUR) AND h.day<=DATE(UTC_TIMESTAMP()+INTERVAL 7 HOUR) GROUP BY i.id,d.reference,i.due HAVING SUM(t.delta)>0 ORDER BY i.due,i.id",
			[a.unit],
		);
	}
	await add(
		"finance.approve",
		"Setujui voucher",
		"?view=finance&voucherId=",
		"SELECT id,reference FROM payment_vouchers WHERE unit_code=? AND state='submitted' AND created_by<>? ORDER BY id",
		[a.unit, a.id],
	);
	for (const [permission, state, label] of [
		["payroll.verify", "draft", "Verifikasi payroll"],
		["payroll.approve", "verified", "Setujui payroll"],
		["payroll.post", "approved", "Posting payroll"],
	]) {
		await add(
			permission,
			label,
			"?view=payroll&runId=",
			"SELECT id,CONCAT(month_key,' · ',kind) reference FROM payroll_runs WHERE unit_code=? AND state=? AND (state='approved' OR created_by<>?) ORDER BY id",
			[a.unit, state, a.id],
		);
	}
	for (const [stage, action, label] of [
		["submitted", "verify", "Verifikasi koreksi payroll"],
		["verified", "approve", "Setujui koreksi payroll"],
		["approved", "post", "Posting koreksi payroll"],
	]) {
		await add(
			"payroll." + action,
			label,
			"?view=payroll&runId=",
			"SELECT CONCAT(c.run_id,'#koreksi-',c.id) id,c.reference FROM payroll_corrections c JOIN payroll_runs r ON r.id=c.run_id WHERE r.unit_code=? AND c.state=? AND (c.state='approved' OR c.created_by<>?) AND (c.state<>'verified' OR c.verified_by<>?) ORDER BY c.id",
			[a.unit, stage, a.id, a.id],
		);
	}
	return tasks;
}
