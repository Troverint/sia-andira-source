import {availableSQL} from "../sales/logistics.ts";
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type { Pool } from "mariadb";
import { body, type Actor } from "../../core/foundation.ts";
import { scoped } from "../m3/shared.ts";
import { decimal, type DB, type Input } from "../purchase/common.ts";
import {
	reviseBatch,
	createBatch,
	processBatch,
	receive,
	weigh,
} from "./process.ts";
import { quarantineLot } from "./shared.ts";
import { inspectOutput } from "./qc.ts";
import { review } from "./cost.ts";
import { productPool } from "../inventory/product-pools.ts";
export function productionRoutes(app: FastifyInstance, pool: Pool) {
	const run = scoped(pool);
	app.post("/production/preview", (req) =>
		run(req, "post", async (db, a) => {
			const b = body(req);
			await db.query("SELECT code FROM unit_kerja WHERE code=? FOR UPDATE", [
				a.unit,
			]);
			await db.query("SAVEPOINT preview_cost");
			try {
				const result = await review(
					db,
					a,
					{ ...b, reference: randomUUID(), note: "Pratinjau jurnal" },
					"finalize",
				);
				return await db.query(
					"SELECT m.code account,m.name,l.debit,l.credit FROM jurnal j JOIN jurnal_baris l ON l.journal_id=j.id JOIN data_induk m ON m.id=l.account_id WHERE j.event_id=? ORDER BY l.line_no",
					[result.event],
				);
			} finally {
				await db.query("ROLLBACK TO SAVEPOINT preview_cost");
			}
		}),
	);
	const commands: [
		string,
		string,
		(db: DB, a: Actor, b: Input) => Promise<unknown>,
	][] = [
		["weigh", "inspect", weigh],
		["receive", "write", receive],
		["batches", "production.work", createBatch],
		["revise", "production.work", reviseBatch],
		["process", "production.work", processBatch],
		["qc", "inspect", inspectOutput],
		...(["submit", "approve", "return", "finalize"] as const).map(
			(
				k,
			): [string, string, (db: DB, a: Actor, b: Input) => Promise<unknown>] => [
				k,
				k === "submit"
					? "production.work"
					: k === "finalize"
						? "post"
						: "approve",
				(db, a, b) => review(db, a, b, k),
			],
		),
	];
	for (const [path, permission, handler] of commands)
		app.post(`/production/${path}`, (req) =>
			run(req, permission, async (db, a) => {
				await db.query("SELECT code FROM unit_kerja WHERE code=? FOR UPDATE", [
					a.unit,
				]);
				return handler(db, a, body(req));
			}),
		);
	app.get("/production", (req) =>
		run(req, "read", async (db, a) => {
			const batches = await db.query(
				`SELECT b.*,p.reference,DATE_FORMAT(b.day,'%Y-%m-%d') date, COALESCE(i.raw_qty,0) raw_qty,
 ROUND(100*o.cpo/NULLIF(i.raw_qty,0),2) oer,ROUND(100*o.pk/NULLIF(i.raw_qty,0),2) ker
 FROM batch_produksi b JOIN batch_biaya_tenaga_kerja p ON p.id=b.id LEFT JOIN
 (SELECT i.batch_id,SUM(IF(m.code='TBS',i.qty,0)) raw_qty FROM rincian_bahan_produksi i JOIN data_induk m ON m.id=i.item_id GROUP BY i.batch_id) i ON i.batch_id=b.id LEFT JOIN
 (SELECT o.batch_id,SUM(IF(m.code='CPO',o.qty,0)) cpo,SUM(IF(m.code='PK',o.qty,0)) pk FROM hasil_produksi o JOIN data_induk m ON m.id=o.item_id GROUP BY o.batch_id) o ON o.batch_id=b.id
 WHERE p.unit_code=? ORDER BY b.day DESC,b.id DESC`,
				[a.unit],
			);
			const outputs = await db.query(
				"SELECT o.*,p.reference,m.code item,qty-processed remaining,ROUND(amount/NULLIF(qty,0),4) cost_per_kg FROM hasil_produksi o JOIN batch_biaya_tenaga_kerja p ON p.id=o.batch_id JOIN data_induk m ON m.id=o.item_id WHERE p.unit_code=? ORDER BY o.id DESC",
				[a.unit],
			);
			const tickets = await db.query(
				"SELECT i.id,i.ticket,i.source_kind,i.net_qty,COALESCE(w.measured_deduction,i.deduction) deduction,w.decision,w.return_reference,i.net_qty-i.deduction accepted,c.event_id,w.gross,w.tare,w.origin,w.grade_note,w.unripe_qty FROM pemeriksaan_penerimaan i LEFT JOIN penimbangan_tbs w ON w.inspection_id=i.id LEFT JOIN kendali_penerimaan_tbs c ON c.inspection_id=i.id WHERE i.unit_code=? ORDER BY i.id DESC",
				[a.unit],
			);
			const stocks = await db.query(
				"SELECT s.*,m.code item,m.uom,l.code location FROM persediaan s JOIN data_induk m ON m.id=s.item_id JOIN data_induk l ON l.id=s.location_id WHERE m.unit_code=? AND s.qty>0 AND l.code<>'KAR' AND (m.code NOT IN ('CPO','PK') OR l.code='ULANG') ORDER BY item,lot",
				[a.unit],
			);
			const actions = await db.query(
				"SELECT x.id,x.reference,x.kind,x.batch_id,x.output_id,p.reference batch_reference,m.code product,mv.lot disposition_lot,x.quantity,x.amount,x.note,JSON_UNQUOTE(JSON_EXTRACT(x.details,'$.parameter')) parameter,JSON_UNQUOTE(JSON_EXTRACT(x.details,'$.result')) result,JSON_UNQUOTE(JSON_EXTRACT(x.details,'$.grade')) grade,DATE_FORMAT(x.day,'%Y-%m-%d') date,e.id event FROM tindakan_produksi x JOIN pencatatan_transaksi e ON e.production_id=x.id LEFT JOIN hasil_produksi o ON o.id=x.output_id LEFT JOIN batch_biaya_tenaga_kerja p ON p.id=x.batch_id LEFT JOIN data_induk m ON m.id=o.item_id LEFT JOIN mutasi_persediaan mv ON mv.event_id=e.id AND mv.line_no=2 AND mv.item_id=o.item_id AND mv.qty>0 WHERE x.unit_code=? ORDER BY x.id DESC",
				[a.unit],
			);
			const items = await db.query(
				"SELECT id,code FROM data_induk WHERE unit_code=? AND kind='item' AND code IN ('CPO','PK')",
				[a.unit],
			);
			const pools = [];
			for (const item of items) {
				const p = await productPool(db, item.id);
				pools.push({
					item: item.code,
					qty: decimal(p.qty, 3),
					amount: decimal(p.value),
					average: p.qty
						? decimal((p.value * 1000n + p.qty / 2n) / p.qty)
						: null,
				});
			}
			const inputs = await db.query(
				"SELECT i.*,p.reference,m.code item,l.code location,(SELECT GROUP_CONCAT(DISTINCT COALESCE(wx.ticket,wp.ticket,opening_doc.number) ORDER BY s.event_id SEPARATOR ', ') FROM mutasi_persediaan s JOIN pencatatan_transaksi e ON e.id=s.event_id LEFT JOIN dokumen opening_doc ON opening_doc.id=e.document_id LEFT JOIN bukti_penerimaan_barang r ON r.doc_id=e.purchase_id LEFT JOIN pemeriksaan_penerimaan wp ON wp.id=r.inspection_id LEFT JOIN tindakan_produksi x ON x.id=e.production_id LEFT JOIN pemeriksaan_penerimaan wx ON wx.id=x.inspection_id WHERE s.item_id=i.item_id AND s.location_id=i.location_id AND s.lot=i.lot AND s.qty>0) receipt FROM rincian_bahan_produksi i JOIN batch_biaya_tenaga_kerja p ON p.id=i.batch_id JOIN data_induk m ON m.id=i.item_id JOIN data_induk l ON l.id=i.location_id WHERE p.unit_code=? ORDER BY i.batch_id DESC,i.sequence",
				[a.unit],
			);
			return {
				batches,
				tickets,
    shortages:await db.query(`SELECT m.code item,k.grade,SUM(l.qty-h.cancelled-h.controlled-h.reserved-h.pending_delivery-h.disputed) demand,COALESCE(f.free,0) free
    FROM rincian_pesanan_penjualan l JOIN pesanan_penjualan o ON o.id=l.order_id JOIN dokumen_penjualan doc ON doc.id=o.id
    JOIN kontrak_penjualan k ON k.id=l.contract_id JOIN data_induk m ON m.id=k.item_id
    JOIN riwayat_pemenuhan_pesanan h ON h.line_id=l.id AND h.doc_id=(SELECT MAX(z.doc_id) FROM riwayat_pemenuhan_pesanan z WHERE z.line_id=l.id)
    LEFT JOIN (SELECT v.item_id,UPPER(v.grade) grade,SUM(v.free) free FROM (${availableSQL}) v WHERE v.unit_code=? AND v.free>0 AND v.day<=DATE(UTC_TIMESTAMP()+INTERVAL 7 HOUR) GROUP BY v.item_id,UPPER(v.grade)) f ON f.item_id=k.item_id AND f.grade=UPPER(k.grade)
    WHERE doc.unit_code=? AND o.approved_by IS NOT NULL GROUP BY m.code,k.grade,f.free`,[a.unit,a.unit]).then((rows:any[])=>rows.map(r=>({...r,gap:Math.round((Number(r.demand)-Number(r.free))*1000)/1000})).filter(r=>r.gap>0)),
    stocks,
    openMonths: await db.query("SELECT month_key FROM periode_akuntansi WHERE closed=0 ORDER BY month_key"),
				pools,
				inputs,
				outputs: outputs.map((o: { id: number }) => ({
					...o,
					quarantine_lot: quarantineLot(o.id),
				})),
				actions: actions.map((x: { output_id: number | null }) => ({
					...x,
					quarantine_lot: x.output_id ? quarantineLot(x.output_id) : null,
				})),
			};
		}),
	);
}
