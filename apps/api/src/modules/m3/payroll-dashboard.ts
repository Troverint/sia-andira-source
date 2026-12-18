import { fail, type Actor } from "../../core/foundation.ts";
import { correctionTotals, correctedAmounts } from "./payroll-read-model.ts";
import type { DB } from "./shared.ts";

export async function payrollDashboard(db: DB, actor: Actor) {
	if (!["hrd", "finance"].includes(actor.role))
		fail(403, "Dashboard tidak tersedia untuk peran ini.");
	const periods = await db.query(
		`SELECT r.id,r.month_key,r.kind,r.state,r.created_by,r.verified_by,
        EXISTS(SELECT 1 FROM payroll_lines pl JOIN employees em ON em.id=pl.employee_id WHERE pl.run_id=r.id AND em.user_id=?) is_self,
        COUNT(s.line_id) employees,COALESCE(SUM(s.corrected_gross),0) gross,
        COALESCE(SUM(s.corrected_net),0) net,COALESCE(SUM(s.corrected_withholding),0) withholding,
        COALESCE(SUM(s.outstanding_amount),0) outstanding,COALESCE(SUM(s.allocated),0) allocated,
        (r.kind='thr' OR NOT EXISTS(SELECT 1 FROM attendance_records a WHERE a.cutoff_id=r.cutoff_id
          AND NOT EXISTS(SELECT 1 FROM payroll_lines x WHERE x.run_id=r.id AND x.employee_id=a.employee_id))) complete_coverage
        FROM payroll_runs r LEFT JOIN (
            SELECT l.id line_id,l.run_id,${correctedAmounts},o.outstanding_amount,
                   COALESCE((SELECT SUM(a.amount) FROM payroll_allocations a WHERE a.line_id=l.id),0)+COALESCE(ct.cost,0) allocated
            FROM payroll_lines l JOIN payroll_runs scoped_run ON scoped_run.id=l.run_id AND scoped_run.unit_code=?
            LEFT JOIN posting_events e ON e.payroll_id=l.run_id
            LEFT JOIN open_items o ON o.event_id=e.id AND o.source_line=l.id AND o.kind='SALARY'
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
        (SELECT COUNT(DISTINCT e.id) FROM employees e JOIN employee_placements p ON p.employee_id=e.id
          WHERE e.unit_code=? AND p.starts<=d.today AND (p.ends IS NULL OR p.ends>=d.today)) active,
        (SELECT COUNT(*) FROM employees e WHERE e.unit_code=? AND (SELECT MIN(p.starts) FROM employee_placements p WHERE p.employee_id=e.id)
          BETWEEN DATE_SUB(d.today,INTERVAL 12 MONTH) AND d.today) new_placements,
        (SELECT COUNT(*) FROM hr_records WHERE unit_code=? AND kind='leave' AND state='Diajukan') leave_pending,
        (SELECT COUNT(*) FROM hr_records WHERE unit_code=? AND kind='contract' AND state='Disetujui'
          AND JSON_VALUE(details,'$.end') BETWEEN DATE_FORMAT(d.today,'%Y-%m-%d') AND DATE_FORMAT(d.today+INTERVAL 35 DAY,'%Y-%m-%d')) expiring
        FROM (SELECT DATE(UTC_TIMESTAMP()+INTERVAL 7 HOUR) today) d`,
		[actor.unit, actor.unit, actor.unit, actor.unit],
	);
	const attendance = await db.query(
		`SELECT DATE_FORMAT(a.day,'%Y-%m-%d') day,COUNT(*) total,SUM(a.status='present') present
        FROM attendance_records a JOIN employees e ON e.id=a.employee_id WHERE e.unit_code=?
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
