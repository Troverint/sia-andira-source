import {positions} from "./positions.ts";
import {assignmentSources} from "./terms.ts";
import { closedMonths } from "./records.ts";
import type { Pool } from "mariadb";
import {
	audit,
	body,
	fail,
	id,
	str,
	type Actor,
} from "../../core/foundation.ts";
import { operationalTasks } from "./tasks.ts";
import { master } from "../purchase/common.ts";
import { scoped, type App } from "../m3/shared.ts";
import { workflows, canRead } from "../../../../../shared/hr-workflows.ts";
import { createRecord, getRecord, employee } from "./records.ts";
import { transition } from "./actions.ts";
function allowed(a: Actor) {
	return Object.keys(workflows).filter((k) =>
		canRead(workflows[k], a.permissions),
	);
}
const summary =
	"r.id,r.created_by,r.kind,r.reference,r.parent_id,CASE WHEN r.kind='vacancy' THEN JSON_VALUE(r.details,'$.headcount') END headcount,CASE WHEN r.kind='vacancy' THEN JSON_VALUE(r.details,'$.salary') END salary,CASE WHEN r.kind='vacancy' THEN JSON_VALUE(r.details,'$.grade') END grade,CASE WHEN r.kind='vacancy' THEN (SELECT COUNT(*) FROM hr_records c WHERE c.parent_id=r.id AND c.kind='candidate' AND c.employee_id IS NOT NULL) END filled,CASE WHEN r.kind='medical' AND ?=0 THEN 'Pemeriksaan kesehatan' ELSE r.title END title,r.state,r.version,r.employee_id,e.name employee,DATE_FORMAT(r.day,'%Y-%m-%d') day,CASE WHEN r.kind='contract' THEN JSON_VALUE(r.details,'$.end') END ends, CASE WHEN r.kind='fieldwork' THEN JSON_VALUE(r.details,'$.harvest') END harvest";
export function supportRoutes(app: App, pool: Pool) {
	const run = scoped(pool);
	app.get("/dashboard/access", (req) =>
		run(req, "master", async (db, a) => {
			if (a.role !== "admin")
				fail(403, "Ringkasan akses hanya tersedia untuk Admin Sistem.");
			const counts: { role: string; active: bigint; inactive: bigint }[] =
				await db.query(
					`SELECT g.role_code AS role, COUNT(DISTINCT IF(u.active=1,u.id,NULL)) AS active,
 COUNT(DISTINCT IF(u.active=0,u.id,NULL)) AS inactive FROM user_roles g
 JOIN users u ON u.id=g.user_id WHERE g.unit_code=? GROUP BY g.role_code ORDER BY g.role_code`,
					[a.unit],
				);
			const [totals] = await db.query(
				`SELECT COUNT(DISTINCT u.id) users,COUNT(DISTINCT IF(u.active=1,u.id,NULL)) active
 FROM user_roles g JOIN users u ON u.id=g.user_id WHERE g.unit_code=?`,
				[a.unit],
			);
			return {
				users: Number(totals.users),
				active: Number(totals.active),
				roles: counts.map((r) => ({
					role: r.role,
					active: Number(r.active),
					inactive: Number(r.inactive),
				})),
			};
		}),
	);
	app.get("/support", (req) =>
		run(req, "portal.self", async (db, a) => {
			const kinds = allowed(a);
			if (!kinds.length) fail(403, "Ruang SDM dan K3 dibatasi.");
			const rows = await db.query(
				`SELECT ${summary} FROM hr_records r LEFT JOIN employees e ON e.id=r.employee_id WHERE r.unit_code=? AND r.kind IN (?) ${a.permissions.includes(workflows.candidate.create)?"":"AND (r.kind<>'candidate' OR JSON_VALUE(r.details,'$.requestedSalary') IS NOT NULL)"} ORDER BY r.id DESC`,
				[a.permissions.includes("safety.manage"), a.unit, kinds],
			);
			const employees = await db.query(
				"SELECT e.id,e.number,e.name FROM employees e WHERE e.unit_code=? AND NOT EXISTS (SELECT 1 FROM hr_records r WHERE r.kind='candidate' AND r.employee_id=e.id AND r.state='Nonaktif') ORDER BY e.name",
				[a.unit],
			);
			const items = kinds.includes("ppe")
				? await db.query(
						"SELECT m.id,m.name FROM ppe_items p JOIN master_records m ON m.id=p.item_id WHERE m.unit_code=? AND m.active=1 ORDER BY m.name",
						[a.unit],
					)
				: [];
			for(const r of rows)if(r.kind==="vacancy"){r.filled=Number(r.filled);if(r.headcount!=null)r.headcount=Number(r.headcount);}
return {
				rows,
				employees,
				items,
				positions:a.permissions.includes(workflows.vacancy.create)?await positions(db,a.unit):[],
 terms:kinds.includes("contract")?await assignmentSources(db,a.unit):[],
 jobs:kinds.includes("contract")?await db.query("SELECT id,reference,title,JSON_VALUE(details,'$.grade') grade,JSON_VALUE(details,'$.salary') salary FROM hr_records WHERE unit_code=? AND kind='vacancy' AND state='Disetujui' ORDER BY id DESC",[a.unit]):[],
 batches:kinds.includes("fieldwork")?await db.query("SELECT p.reference,p.month_key FROM payroll_batches p JOIN production_batches b ON b.id=p.id WHERE p.unit_code=? ORDER BY p.id DESC",[a.unit]):[],
 lots:kinds.includes("ppe")?await db.query("SELECT s.item_id,s.location_id,s.lot,s.qty FROM stock_balances s JOIN ppe_items p ON p.item_id=s.item_id JOIN master_records m ON m.id=p.item_id WHERE m.unit_code=? AND s.qty>0 ORDER BY s.lot",[a.unit]):[],
 closedMonths: kinds.includes("contract")
					? await closedMonths(db, a.unit)
					: [],
			};
		}),
	);
	app.get("/support/records/:id", (req) =>
		run(req, "portal.self", async (db, a) => {
			const r = await getRecord(db, a, (req.params as { id: string }).id);
			if(r.kind==="candidate"&&!a.permissions.includes(workflows.candidate.create)&&!(typeof r.details==="string"?JSON.parse(r.details):r.details).requestedSalary)fail(403,"Hanya pelamar yang mengajukan negosiasi dapat ditinjau Manajemen.");
 const entries = await db.query(
				"SELECT h.version,h.action,h.state,DATE_FORMAT(h.day,'%Y-%m-%d') day,h.actor_role,u.name actor,h.note,h.details FROM hr_history h JOIN users u ON u.id=h.actor_id WHERE record_id=? ORDER BY h.version",
				[r.id],
			);
			const redact =
				r.kind === "medical" && !a.permissions.includes("safety.manage");
			const data =
				typeof r.details === "string" ? JSON.parse(r.details) : r.details;
			return {
				id: r.id,
				reference: r.reference,
				title: redact ? "Pemeriksaan kesehatan" : r.title,
				state: r.state,
				version: r.version,
				employee: r.employee,
				details: redact ? { fitness: data.fitness, next: data.next } : data,
				history: entries.map(
					(h: { action: string; note: string; details: unknown }) =>
						redact ? { ...h, note: "", details: {} } : h,
				),
			};
		}),
	);
	app.post("/support/leave/quota", (req) =>
		run(req, "hr.write", async (db, a) => {
			const b = body(req),
				e = await employee(db, a, b.employeeId),
				year = id(b.year),
				days = Number(b.days);
			if (
				year < 1000 ||
				year > 9999 ||
				b.days == null ||
				String(b.days).trim() === "" ||
				!Number.isInteger(days) ||
				days < 0 ||
				days > 366
			)
				fail(422, "Periksa tahun dan kuota cuti.");
			const [old] = await db.query(
				"SELECT days_used FROM leave_entitlements WHERE employee_id=? AND benefit_year=? FOR UPDATE",
				[e.id, year],
			);
			if (old?.days_used > days)
				fail(409, "Kuota lebih kecil dari cuti yang sudah terpakai.");
			if (old)
				await db.query(
					"UPDATE leave_entitlements SET days_total=? WHERE employee_id=? AND benefit_year=?",
					[days, e.id, year],
				);
			else
				await db.query(
					"INSERT INTO leave_entitlements(employee_id,benefit_year,days_total) VALUES(?,?,?)",
					[e.id, year, days],
				);
			await audit(db, a, "hr.quota", `${e.id} ${year} ${days}`);
			return { id: e.id };
		}),
	);
	app.post("/support/catalog/items", (req) =>
		run(req, "master", async (db, a) => {
			const item = await master(db, a, body(req).itemId, "item");
			const [u] = await db.query("SELECT uom FROM master_records WHERE id=?", [
				item.id,
			]);
			if (u.uom !== "PCS") fail(422, "APD harus menggunakan satuan PCS.");
			await db.query("INSERT IGNORE INTO ppe_items VALUES(?)", [item.id]);
			return { id: item.id };
		}),
	);
	app.post("/support/:kind", (req) =>
		run(req, "portal.self", (db, a) =>
			createRecord(db, a, (req.params as { kind: string }).kind, body(req)),
		),
	);
	app.post("/support/records/:id/:action", (req) =>
		run(req, "portal.self", (db, a) => {
			const p = req.params as { id: string; action: string };
			return transition(db, a, id(p.id), p.action, body(req));
		}),
	);
	app.get("/profile", (req) =>
		run(req, "portal.self", async (db, a) => {
			const [u] = await db.query(
				"SELECT u.name,u.email,COALESCE(p.display_name,u.name) displayName FROM users u LEFT JOIN profile_preferences p ON p.user_id=u.id WHERE u.id=?",
				[a.id],
			);
			const tasks = Object.entries(workflows).flatMap(([kind, flow]) =>
				flow.steps
					.filter(
						(s) =>
							s.action !== "withdraw" &&
							s.action !== "amend" &&
							s.action !== "reviseDates" &&
							a.permissions.includes(s.permission),
					)
					.flatMap((s) =>
						s.from.map((state) => [
							kind,
							state,
							["approve", "archive", "reject"].includes(s.action) &&
							s.permission !== flow.create
								? a.id
								: 0,
						]),
					),
			);
			const pending = tasks.length
				? await db.query(
						"SELECT id,kind,reference,state FROM hr_records WHERE unit_code=? AND (" +
							tasks
								.map(() => "(kind=? AND state=? AND created_by<>?)")
								.join(" OR ") +
							") ORDER BY id DESC",
						[a.unit, ...tasks.flat()],
					)
				: [];
			return {
				...u,
				unit: a.unit,
				role: a.role,
				pending,
				operations: await operationalTasks(db, a),
			};
		}),
	);
	app.post("/profile", (req) =>
		run(req, "portal.self", async (db, a) => {
			const name = str(body(req).displayName, 100);
			await db.query("INSERT IGNORE INTO profile_preferences VALUES(?,?)", [
				a.id,
				name,
			]);
			await db.query(
				"UPDATE profile_preferences SET display_name=? WHERE user_id=?",
				[name, a.id],
			);
			return { displayName: name };
		}),
	);
}
