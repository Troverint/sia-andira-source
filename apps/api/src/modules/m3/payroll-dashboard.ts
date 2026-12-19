import { fail, type Actor } from "../../core/foundation.ts";
import { correctionTotals, correctedAmounts } from "./payroll-read-model.ts";
import type { DB } from "./shared.ts";

export async function payrollDashboard(db: DB, actor: Actor) {
	if (!["hrd", "finance"].includes(actor.role))
		fail(403, "Dashboard tidak tersedia untuk peran ini.");
	const periods = await db.query(
		`SELECT r.id,r.month_key,r.kind,r.state,r.created_by,r.verified_by,
        EXISTS(SELECT 1 FROM rincian_penggajian pl JOIN karyawan em ON em.id=pl.employee_id WHERE pl.run_id=r.id AND em.user_id=?) is_self,
        COUNT(s.line_id) employees,COALESCE(SUM(s.corrected_gross),0) gross,
        COALESCE(SUM(s.corrected_net),0) net,COALESCE(SUM(s.corrected_withholding),0) withholding,
        COALESCE(SUM(s.outstanding_amount),0) outstanding,COALESCE(SUM(s.allocated),0) allocated,
        (r.kind='thr' OR NOT EXISTS(SELECT 1 FROM presensi a WHERE a.cutoff_id=r.cutoff_id
          AND NOT EXISTS(SELECT 1 FROM rincian_penggajian x WHERE x.run_id=r.id AND x.employee_id=a.employee_id))) complete_coverage
        FROM penggajian r LEFT JOIN (
            SELECT l.id line_id,l.run_id,${correctedAmounts},o.outstanding_amount,
                   COALESCE((SELECT SUM(a.amount) FROM alokasi_biaya_tk a WHERE a.line_id=l.id),0)+COALESCE(ct.cost,0) allocated
            FROM rincian_penggajian l JOIN penggajian scoped_run ON scoped_run.id=l.run_id AND scoped_run.unit_code=?
            LEFT JOIN pencatatan_transaksi e ON e.payroll_id=l.run_id
            LEFT JOIN utang_piutang o ON o.event_id=e.id AND o.source_line=l.id AND o.kind='SALARY'
            ${correctionTotals}
        ) s ON s.run_id=r.id WHERE r.unit_code=?
        GROUP BY r.id,r.month_key,r.kind,r.state,r.created_by,r.verified_by,r.cutoff_id
        ORDER BY r.month_key DESC,r.kind,r.id DESC`,
		[actor.id, actor.unit, actor.unit],
	);
	const runs = periods.map(
		(r: { employees: bigint; complete_coverage: number }) => ({
			...r,
			employees: Number(r.employees),
			complete_coverage: Number(r.complete_coverage),
		}),
	);
	if (actor.role !== "hrd") return { runs };
	const [hr] = await db.query(
		`SELECT
        (SELECT COUNT(DISTINCT e.id) FROM karyawan e JOIN penempatan_karyawan p ON p.employee_id=e.id
          WHERE e.unit_code=? AND p.starts<=d.today AND (p.ends IS NULL OR p.ends>=d.today)) active,
        (SELECT COUNT(*) FROM karyawan e WHERE e.unit_code=? AND (SELECT MIN(p.starts) FROM penempatan_karyawan p WHERE p.employee_id=e.id)
          BETWEEN DATE_SUB(d.today,INTERVAL 12 MONTH) AND d.today) new_placements,
        (SELECT COUNT(*) FROM dokumen_sdm WHERE unit_code=? AND kind='leave' AND state='Diajukan') leave_pending,
        (SELECT COUNT(*) FROM dokumen_sdm WHERE unit_code=? AND kind='contract' AND state='Disetujui'
          AND JSON_VALUE(details,'$.end') BETWEEN DATE_FORMAT(d.today,'%Y-%m-%d') AND DATE_FORMAT(d.today+INTERVAL 35 DAY,'%Y-%m-%d')) expiring
        FROM (SELECT DATE(UTC_TIMESTAMP()+INTERVAL 7 HOUR) today) d`,
		[actor.unit, actor.unit, actor.unit, actor.unit],
	);
	const attendance = await db.query(
		`SELECT DATE_FORMAT(a.day,'%Y-%m-%d') day,COUNT(*) total,SUM(a.status='present') present
        FROM presensi a JOIN karyawan e ON e.id=a.employee_id WHERE e.unit_code=?
        GROUP BY a.day ORDER BY a.day DESC LIMIT 5`,
		[actor.unit],
	);
	return {
		runs,
		hr: {
			active: Number(hr.active),
			new_placements: Number(hr.new_placements),
			expiring: Number(hr.expiring),
			leave_pending: Number(hr.leave_pending),
		},
		attendance: attendance.map(
			(d: { day: string; total: bigint; present: string }) => ({
				day: d.day,
				total: Number(d.total),
				present: Number(d.present),
			}),
		),
	};
}
