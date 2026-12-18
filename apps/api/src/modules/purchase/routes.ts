import type { FastifyInstance, FastifyRequest } from "fastify";
import type { Pool } from "mariadb";
import {
	actor,
	audit,
	body,
	fail,
	id,
	str,
	transaction,
	version,
	type Actor,
} from "../../core/foundation.ts";
import {
	date,
	decimal,
	doc,
	kinds,
	master,
	permission,
	cents,
	type DB,
} from "./common.ts";
import { approvePurchase, createPurchase } from "./documents.ts";
import { weigh } from "../production/process.ts";
import { postPurchase } from "./posting.ts";
export function purchaseRoutes(app: FastifyInstance, pool: Pool) {
	const run = <T>(
		req: FastifyRequest,
		p: string,
		fn: (db: DB, a: Actor) => Promise<T>,
	) => transaction(pool, async (db) => fn(db, await actor(db, req, p)));
	const key = (req: FastifyRequest) => id((req.params as { id: string }).id);
	app.get("/purchase", (req) =>
		run(req, "read", async (db, a) => {
			const docs = await db.query(
				`SELECT d.id,d.kind,d.reference,d.state,d.version,d.created_by,d.parent_id,d.vendor_id,DATE_FORMAT(d.effective_date,'%Y-%m-%d') date,e.id event_id,j.id journal_id FROM purchase_documents d LEFT JOIN posting_events e ON e.purchase_id=d.id LEFT JOIN journal_entries j ON j.event_id=e.id WHERE d.unit_code=? ORDER BY d.id DESC`,
				[a.unit],
			);
			const stock = await db.query(
				"SELECT s.item_id,s.location_id,l.code location,m.uom,SUM(s.qty) qty FROM stock_balances s JOIN master_records m ON m.id=s.item_id JOIN master_records l ON l.id=s.location_id WHERE m.unit_code=? AND l.unit_code=? GROUP BY s.item_id,s.location_id,l.code,m.uom ORDER BY l.code",
				[a.unit, a.unit],
			);
			const budgets = await db.query(
				"SELECT b.*,m.code center,ceiling-committed-realized available FROM purchase_budgets b JOIN master_records m ON m.id=b.center_id WHERE m.unit_code=? ORDER BY month_key DESC",
				[a.unit],
			);
			const lines = await db.query(
				"SELECT l.*,d.kind,m.code item,m.uom,COALESCE(h.held,0) held_qty,l.qty-l.used_qty-COALESCE(h.held,0) remaining FROM purchase_lines l JOIN purchase_documents d ON d.id=l.doc_id JOIN master_records m ON m.id=l.item_id LEFT JOIN (SELECT r.po_line,SUM(r.held-r.hold_resolved) held FROM purchase_receipts r JOIN purchase_documents b ON b.id=r.doc_id WHERE b.state='posted' GROUP BY r.po_line) h ON h.po_line=l.id WHERE d.unit_code=? ORDER BY l.id",
				[a.unit],
			);
			const receipts = await db.query(
				"SELECT r.*,d.reference,r.held-r.hold_resolved unresolved,r.accepted-r.billed-r.returned_unbilled unbilled,r.accrual-COALESCE(i.basis,0)-COALESCE(t.reversed,0) unbilled_amount FROM purchase_receipts r JOIN purchase_documents d ON d.id=r.doc_id LEFT JOIN (SELECT receipt_id,SUM(basis) basis FROM purchase_allocations a JOIN purchase_documents inv ON inv.id=a.invoice_id WHERE inv.state='posted' GROUP BY receipt_id) i ON i.receipt_id=d.id LEFT JOIN (SELECT receipt_id,-SUM(m.amount) reversed FROM purchase_returns pr JOIN posting_events e ON e.purchase_id=pr.doc_id JOIN stock_movements m ON m.event_id=e.id WHERE pr.allocation_id IS NULL GROUP BY receipt_id) t ON t.receipt_id=d.id WHERE d.unit_code=? ORDER BY r.doc_id DESC",
				[a.unit],
			);
			const allocations = await db.query(
				"SELECT l.* FROM purchase_allocations l JOIN purchase_documents d ON d.id=l.invoice_id WHERE d.unit_code=? ORDER BY l.id",
				[a.unit],
			);
			const ap = await db.query(
				`SELECT d.id,d.reference,m.name vendor,DATE_FORMAT(d.due_date,'%Y-%m-%d') due_date,o.original_amount,o.outstanding_amount,GREATEST(0,DATEDIFF(DATE(UTC_TIMESTAMP()+INTERVAL 7 HOUR),d.due_date)) overdue_days FROM open_items o JOIN posting_events e ON e.id=o.event_id JOIN purchase_documents d ON e.purchase_id=d.id JOIN master_records m ON m.id=d.vendor_id WHERE o.kind='AP' AND d.unit_code=? ORDER BY d.due_date,d.id`,
				[a.unit],
			);
			const inspections = await db.query(
				"SELECT i.id,i.ticket,i.source_kind,i.vendor_id,i.net_qty,i.deduction,c.event_id FROM purchase_inspections i LEFT JOIN tbs_receipt_claims c ON c.inspection_id=i.id WHERE i.unit_code=? ORDER BY i.id DESC",
				[a.unit],
			);
			const credits = await db.query(
				"SELECT c.*,d.id doc_id,m.name vendor FROM vendor_credits c JOIN posting_events e ON e.id=c.event_id JOIN purchase_documents d ON d.id=e.purchase_id JOIN master_records m ON m.id=c.vendor_id WHERE d.unit_code=?",
				[a.unit],
			);
			return {
				stock,
				docs,
				budgets,
				lines,
				receipts,
				allocations,
				ap,
				inspections,
				credits,
			};
		}),
	);
	app.get("/purchase/documents/:id", (req) =>
		run(req, "read", async (db, a) => {
			const d = await doc(db, a, key(req));
			const [returned] =
				d.kind === "RET"
					? await db.query(
							`SELECT r.qty,n.reference credit_note,b.reference receipt,i.reference invoice,l.qty invoice_qty,
   l.returned_qty,p.item_id,m.code item,m.uom FROM purchase_returns r JOIN purchase_documents b ON b.id=r.receipt_id
   JOIN purchase_receipts s ON s.doc_id=r.receipt_id JOIN purchase_lines p ON p.id=s.po_line JOIN master_records m ON m.id=p.item_id
   LEFT JOIN purchase_allocations l ON l.id=r.allocation_id LEFT JOIN purchase_documents i ON i.id=l.invoice_id
   LEFT JOIN supplier_credit_notes n ON n.return_id=r.doc_id WHERE r.doc_id=?`,
							[d.id],
						)
					: [];
			return {
				document: d,
				returned,
				history: await db.query(
					"SELECT h.version,h.action,h.note,h.role_code,u.name actor,h.created_at FROM purchase_history h JOIN users u ON u.id=h.actor_id WHERE doc_id=? ORDER BY version",
					[d.id],
				),
				journal: await db.query(
					"SELECT j.id,m.code,m.name,l.debit,l.credit FROM posting_events e JOIN journal_entries j ON j.event_id=e.id JOIN journal_lines l ON l.journal_id=j.id JOIN master_records m ON m.id=l.account_id WHERE e.purchase_id=? ORDER BY l.line_no",
					[d.id],
				),
			};
		}),
	);
	app.post("/purchase/budgets", (req) =>
		run(req, "budget", async (db, a) => {
			const b = body(req),
				center = await master(db, a, b.centerId, "cost_center"),
				month = str(b.month, 7);
			date(`${month}-01`);
			const cap = decimal(cents(b.ceiling));
			const [old] = await db.query(
				"SELECT id,ceiling,committed+realized>CAST(? AS DECIMAL(18,2)) exceeded FROM purchase_budgets WHERE center_id=? AND month_key=? FOR UPDATE",
				[cap, center.id, month],
			);
			if (old?.exceeded)
				fail(409, "Plafon lebih rendah dari anggaran terikat.");
			if (old)
				await db.query("UPDATE purchase_budgets SET ceiling=? WHERE id=?", [
					cap,
					old.id,
				]);
			else
				await db.query(
					"INSERT INTO purchase_budgets(center_id,month_key,ceiling) VALUES(?,?,?)",
					[center.id, month, cap],
				);
			await audit(
				db,
				a,
				"purchase.budget",
				[center.code, month, old?.ceiling ?? "0", cap, str(b.note, 100)].join(
					" ",
				),
			);
			return { ok: true };
		}),
	);
	app.post("/purchase/inspections", (req) =>
		run(req, "inspect", (db, a) => weigh(db, a, body(req))),
	);
	for (const [path, kind] of Object.entries(kinds)) {
		app.post(`/purchase/${path}`, (req) =>
			run(req, permission[kind], (db, a) =>
				createPurchase(db, a, kind, body(req)),
			),
		);
		if (["BPB", "INV", "RET"].includes(kind))
			app.post(`/purchase/${path}/:id/post`, (req) =>
				run(req, kind === "BPB" ? "write" : "post", (db, a) => {
					if (
						req.body !== undefined &&
						(typeof req.body !== "object" ||
							req.body === null ||
							Array.isArray(req.body) ||
							Object.keys(req.body).length)
					)
						fail(422, "Posting memakai dokumen yang tersimpan.");
					return postPurchase(
						db,
						a,
						key(req),
						version(req),
						req.headers["idempotency-key"],
						kind,
					);
				}),
			);
	}
	for (const action of ["approve", "return", "revise", "send"]) {
		app.post(`/purchase/documents/:id/${action}`, (req) =>
			run(
				req,
				action === "send" ? "buy" : action === "revise" ? "read" : "approve",
				async (db, a) => {
					const d = await doc(db, a, key(req));
					if (
						action === "revise" &&
						!a.permissions.includes(
							permission[d.kind as keyof typeof permission],
						)
					)
						fail(403, "Izin revisi tidak tersedia.");
					return approvePurchase(db, a, d.id, version(req), action, body(req));
				},
			),
		);
	}
}
