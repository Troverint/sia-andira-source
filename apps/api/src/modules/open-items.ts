import type { PoolConnection } from "mariadb";
import { fail } from "../core/foundation.ts";
/** A cycle calls this inside its posting transaction only when it recognizes a receivable or liability. */
export async function recordOpenItem(
	db: PoolConnection,
	eventId: number,
	unit: string,
	kind: "AP" | "AR" | "SALARY" | "DEDUCTION",
	line: number,
	amount: string,
) {
	if (
		!Number.isSafeInteger(line) ||
		line < 1 ||
		!/^\d{1,16}(\.\d{1,2})?$/.test(amount) ||
		!/[1-9]/.test(amount)
	)
		fail(422, "Baris atau nominal subledger tidak valid.");
	const result = await db.query(
		`INSERT INTO utang_piutang(event_id,unit_code,kind,source_line,original_amount,outstanding_amount)
 SELECT e.id,COALESCE(d.unit_code,p.unit_code,r.unit_code,s.unit_code),?,?,?,? FROM pencatatan_transaksi e LEFT JOIN dokumen d ON d.id=e.document_id LEFT JOIN dokumen_pengadaan p ON p.id=e.purchase_id LEFT JOIN penggajian r ON r.id=e.payroll_id LEFT JOIN dokumen_penjualan s ON s.id=e.sale_id WHERE e.id=? AND COALESCE(d.unit_code,p.unit_code,r.unit_code,s.unit_code)=?`,
		[kind, line, amount, amount, eventId, unit],
	);
	if (!result.affectedRows) fail(404, "Sumber subledger tidak tersedia.");
	return Number(result.insertId);
}
