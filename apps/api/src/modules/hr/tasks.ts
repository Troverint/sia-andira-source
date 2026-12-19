import {voucherContainsOwnSalary} from "../m3/payroll-access.ts";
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
		"SELECT id,reference FROM dokumen_pengadaan WHERE unit_code=? AND kind IN ('PR','PO','INV','RET') AND state='submitted' AND created_by<>? ORDER BY id",
		[a.unit, a.id],
	);
	await add(
		"approve",
		"Tinjau laporan produksi",
		"?view=production&event=",
		"SELECT MAX(x.id) id,p.reference FROM batch_produksi b JOIN batch_biaya_tenaga_kerja p ON p.id=b.id JOIN tindakan_produksi x ON x.batch_id=b.id AND x.kind='submit' WHERE p.unit_code=? AND b.state='submitted' AND b.submitted_by<>? GROUP BY b.id,p.reference ORDER BY b.id",
		[a.unit, a.id],
	);
	await add(
		"approve",
		"Tinjau pesanan penjualan",
		"?view=sales&event=",
		"SELECT o.id,d.reference FROM pesanan_penjualan o JOIN dokumen_penjualan d ON d.id=o.id WHERE d.unit_code=? AND o.approved_by IS NULL AND d.actor_id<>? ORDER BY o.id",
		[a.unit, a.id],
	);
	await add(
		"write",
		"BPB menunggu posting",
		"?view=purchase&purchaseId=",
		"SELECT id,reference FROM dokumen_pengadaan WHERE unit_code=? AND kind='BPB' AND state='submitted' ORDER BY id",
		[a.unit],
	);
	await add(
		"inspect",
		"QC menunggu hasil",
		"?view=production&outputId=",
		"SELECT o.id,CONCAT(p.reference,' / ',m.code) reference FROM hasil_produksi o JOIN batch_biaya_tenaga_kerja p ON p.id=o.batch_id JOIN data_induk m ON m.id=o.item_id WHERE p.unit_code=? AND o.processed<o.qty ORDER BY o.id",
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
			"SELECT i.id,d.reference FROM faktur_penjualan i JOIN dokumen_penjualan d ON i.id=d.id JOIN mutasi_piutang t ON t.invoice_id=i.id JOIN dokumen_penjualan h ON h.id=t.doc_id WHERE d.unit_code=? AND i.due<DATE(UTC_TIMESTAMP()+INTERVAL 7 HOUR) AND h.day<=DATE(UTC_TIMESTAMP()+INTERVAL 7 HOUR) GROUP BY i.id,d.reference,i.due HAVING SUM(t.delta)>0 ORDER BY i.due,i.id",
			[a.unit],
		);
	}
	await add(
		"finance.approve",
		"Setujui voucher",
		"?view=finance&voucherId=",
		`SELECT v.id,v.reference FROM voucher_pembayaran v WHERE v.unit_code=? AND v.state='submitted' AND v.created_by<>? AND NOT ${voucherContainsOwnSalary} ORDER BY v.id`,
  [a.unit, a.id, a.id],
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
			`SELECT r.id, CONCAT(r.month_key,' · ',r.kind) reference FROM penggajian r
       WHERE r.unit_code=? AND r.state=?
       AND (r.state='approved' OR r.created_by<>?)
       AND (r.state='draft' OR (r.verified_by IS NOT NULL AND r.verified_by<>r.created_by))
       AND (r.state<>'verified' OR r.verified_by<>?)
       AND NOT EXISTS(SELECT 1 FROM rincian_penggajian l JOIN karyawan emp ON emp.id=l.employee_id
                      WHERE l.run_id=r.id AND emp.user_id=?)
       ORDER BY r.id`,
   [a.unit, state, a.id, a.id, a.id],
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
			`SELECT CONCAT(c.run_id,'#koreksi-',c.id) id,c.reference FROM koreksi_penggajian c
       JOIN penggajian r ON r.id=c.run_id JOIN rincian_penggajian l ON l.id=c.line_id
       JOIN karyawan emp ON emp.id=l.employee_id
       WHERE r.unit_code=? AND c.state=? AND (c.state='approved' OR c.created_by<>?)
       AND (c.state='submitted' OR (c.verified_by IS NOT NULL AND c.verified_by<>c.created_by))
       AND (c.state<>'verified' OR c.verified_by<>?)
       AND (emp.user_id IS NULL OR emp.user_id<>?)
       ORDER BY c.id`,
   [a.unit, stage, a.id, a.id, a.id],
		);
	}
	return tasks;
}
