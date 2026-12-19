import { fail, type Actor } from "../../core/foundation.ts";
import type { DB } from "./shared.ts";

// Role changes never change the employee identity of a signed-in user.
export function independentRecipient(actor: Actor, recipient: number | null) {
	if (recipient === actor.id)
		fail(
			403,
			"Anda penerima gaji ini. Minta petugas lain dengan kewenangan yang sama membuka Penggajian dan memproses slip tersebut.",
		);
}
export async function independentRun(db: DB, actor: Actor, runId: number) {
	const [recipient] = await db.query(
		"SELECT e.user_id FROM rincian_penggajian l JOIN karyawan e ON e.id=l.employee_id WHERE l.run_id=? AND e.user_id=? LIMIT 1",
		[runId, actor.id],
	);
	independentRecipient(actor, recipient?.user_id);
}

// Use the exact salary line behind the liability. A co-worker's pay and
// unrelated supplier bills remain actionable within the same unit.
export const voucherContainsOwnSalary = `EXISTS (
 SELECT 1 FROM rincian_voucher_pembayaran pl
 JOIN utang_piutang o ON o.id=pl.open_item_id AND o.kind='SALARY'
 JOIN pencatatan_transaksi e ON e.id=o.event_id
 JOIN rincian_penggajian l ON l.run_id=e.payroll_id AND l.id=o.source_line
 JOIN karyawan emp ON emp.id=l.employee_id
 WHERE pl.voucher_id=v.id AND emp.user_id=?
)`;
