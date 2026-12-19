import { jakartaToday } from "../../../../../shared/trade.ts";
import type { FastifyInstance } from "fastify";
import type { Pool } from "mariadb";
import { body, id } from "../../core/foundation.ts";
import { scoped } from "../m3/shared.ts";
import { date, decimal } from "../purchase/common.ts";
import { command, exposure, type Handler } from "./core.ts";
import {
	customer,
	contract,
	quote,
	amend,
	createOrder,
	approve,
	reserve,
	cancel,
	dispatch,
	delivery,
	dispute,
	availableSQL,
} from "./logistics.ts";
import {
	invoice,
	receiveReturn,
	returnQC,
	creditNote,
	approveCredit,
} from "./billing.ts";
import {
	receipt,
	classify,
	allocate,
	reverse,
	refundRequest,
	refund,
} from "./cash.ts";
export function salesRoutes(app: FastifyInstance, pool: Pool, createContract:Handler=contract) {
	const run = scoped(pool);
	const commands: [string, string, Handler][] = [
		["customers", "approve", customer],
		["contracts", "sales.write", createContract],
		["quotes", "sales.write", quote],
		["amend", "sales.write", amend],
		["orders", "sales.write", createOrder],
		["approve", "approve", approve],
		["reserve", "write", reserve],
		["cancel", "approve", cancel],
		["dispatch", "write", dispatch],
		["delivery", "write", delivery],
		["dispute", "approve", dispute],
		["invoices", "finance.write", invoice],
		["returns", "write", receiveReturn],
		["return-qc", "inspect", returnQC],
		["credit-notes", "finance.write", creditNote],
		["credit-approve", "approve", approveCredit],
		["receipts", "finance.reconcile", receipt],
		["classify", "finance.reconcile", classify],
		["allocate", "finance.write", allocate],
		["reverse", "approve", reverse],
		["refund-requests", "finance.write", refundRequest],
		["refund-approve", "approve", (c) => refund(c, true)],
		["refund-pay", "finance.reconcile", (c) => refund(c, false)],
	];
	for (const [kind, permission, handler] of commands)
		app.post(`/sales/${kind}`, (req) =>
			run(req, permission, (db, a) => command(db, a, kind, body(req), handler)),
		);
	app.get("/sales", (req) =>
		run(req, "sales.read", async (db, a) => {
			const result: Record<
				string,
				Array<{ id: number; exposure?: string }>
			> = {};
			for (const [key, table] of Object.entries({
				customers: "pelanggan",
				contracts: "kontrak_penjualan",
				quotes: "penawaran_penjualan",
				orders: "pesanan_penjualan",
				reservations: "pencadangan_persediaan",
				shipments: "surat_jalan",
				controls: "pengalihan_kendali",

				funds: "dana_pelanggan",
				allocations: "alokasi_pembayaran",
				returns: "retur_penjualan",
				credits: "nota_kredit",
				refunds: "pengembalian_dana",
			})) {
				const bankAccess =
					a.permissions.includes("finance.read") ||
					a.permissions.includes("post");
				if (
					!bankAccess &&
					["refunds", "funds", "allocations", "credits"].includes(key)
				) {
					result[key] = [];
					continue;
				}
				const columns = key==="contracts"?"s.*,DATE_FORMAT(d.day,'%Y-%m-%d') contract_day, JSON_VALUE(d.details,'$.depositPercent') deposit_percent":key==="orders"?"s.*,(SELECT COALESCE(SUM(f.amount),0) FROM dana_pelanggan f JOIN dokumen_penjualan fd ON fd.id=f.id WHERE f.order_id=s.id AND f.kind='deposit' AND fd.day<=DATE(UTC_TIMESTAMP()+INTERVAL 7 HOUR)) deposit_paid":key === "customers" && !bankAccess
						? "s.id,s.name,s.credit_limit"
						: "s.*";
				result[key] = await db.query(
					`SELECT ${columns},d.reference,d.actor_id FROM ${table} s JOIN dokumen_penjualan d ON d.id=s.id WHERE d.unit_code=? ORDER BY s.id DESC`,
					[a.unit],
				);
			}
			result.invoices = await db.query(
				"SELECT i.*,d.reference,d.actor_id,o.outstanding_amount outstanding FROM faktur_penjualan i JOIN dokumen_penjualan d ON d.id=i.id JOIN utang_piutang o ON o.id=i.open_item_id WHERE d.unit_code=? ORDER BY i.id DESC",
				[a.unit],
			);
			for (const c of result.customers)
				c.exposure = decimal(await exposure(db, c.id));
			result.checks = await db.query(
				"SELECT c.*,l.order_id FROM pemeriksaan_pesanan_penjualan c JOIN rincian_pesanan_penjualan l ON l.id=c.line_id JOIN dokumen_penjualan d ON d.id=c.approval_id WHERE d.unit_code=? ORDER BY c.line_id DESC",
				[a.unit],
			);
			result.lines = await db.query(
				"SELECT l.*,d.actor_id maker,(SELECT MAX(h.doc_id) FROM riwayat_pemenuhan_pesanan h JOIN dokumen_penjualan z ON z.id=h.doc_id WHERE h.line_id=l.id AND z.kind='amend') revision,(SELECT MAX(q.id) FROM penawaran_penjualan q WHERE q.accepted_order=l.order_id AND q.contract_id=l.contract_id) quote_id,m.code item,k.grade FROM rincian_pesanan_penjualan l JOIN dokumen_penjualan d ON d.id=l.order_id JOIN kontrak_penjualan k ON k.id=l.contract_id JOIN data_induk m ON m.id=k.item_id WHERE d.unit_code=? ORDER BY l.id DESC",
				[a.unit],
			);
			result.invoiceLines = await db.query(
				`SELECT l.*, so.reference order_reference, item.code product, r.lot qc_lot,
                c.shipment_id, sj.reference shipment_reference, basis.kind basis_kind,
                basis.reference basis_reference, proof.reference proof_reference
               FROM rincian_faktur_penjualan l
               JOIN dokumen_penjualan d ON d.id=l.invoice_id
               JOIN rincian_pesanan_penjualan sl ON sl.id=l.line_id
               JOIN dokumen_penjualan so ON so.id=sl.order_id
               JOIN kontrak_penjualan contract ON contract.id=sl.contract_id
               JOIN data_induk item ON item.id=contract.item_id
               LEFT JOIN pengalihan_kendali c ON c.id=l.control_id
               LEFT JOIN dokumen_penjualan basis ON basis.id=c.id
               LEFT JOIN surat_jalan s ON s.id=c.shipment_id
               LEFT JOIN dokumen_penjualan sj ON sj.id=s.id
               LEFT JOIN pencadangan_persediaan r ON r.id=s.reservation_id AND r.line_id=l.line_id
               LEFT JOIN bukti_serah_terima e ON e.id=c.id AND e.shipment_id=s.id
               LEFT JOIN dokumen_penjualan proof ON proof.id=e.id
               WHERE d.unit_code=? ORDER BY l.id DESC`,
				[a.unit],
			);
			const released = await db.query(
				`SELECT CAST(v.lot_id AS CHAR) id,v.lot,m.code item,g.code location,v.grade,v.free,DATE_FORMAT(v.day,'%Y-%m-%d') release_day FROM (${availableSQL}) v JOIN data_induk m ON m.id=v.item_id JOIN data_induk g ON g.id=v.location_id WHERE v.unit_code=? AND v.free>0 ORDER BY v.day,v.lot`,
				[a.unit],
			);
			// Preserve the dashboard as of today. A dated form may use a different open period.
   const today=jakartaToday();
   result.lots=released.filter((row:{release_day:string})=>row.release_day<=today);
   result.scheduledLots=released.filter((row:{release_day:string})=>row.release_day>today);
   result.depositsByDay=await db.query(
    "SELECT f.order_id,DATE_FORMAT(d.day,'%Y-%m-%d') day,SUM(f.amount) deposit_paid FROM dana_pelanggan f JOIN dokumen_penjualan d ON d.id=f.id WHERE d.unit_code=? AND f.kind='deposit' GROUP BY f.order_id,d.day",
    [a.unit],
   );
   result.proofs = await db.query(
				"SELECT z.*,d.reference,sj.reference shipment_reference,JSON_VALUE(d.details,\u0027$.evidence\u0027) evidence,JSON_VALUE(d.details,\u0027$.recipient\u0027) recipient FROM bukti_serah_terima z JOIN dokumen_penjualan d ON d.id=z.id JOIN dokumen_penjualan sj ON sj.id=z.shipment_id WHERE d.unit_code=? ORDER BY z.id DESC",
				[a.unit],
			);
			result.banks = await db.query(
				"SELECT id,code FROM kas_bank WHERE unit_code=?",
				[a.unit],
			);
			result.documents = await db.query(
				"SELECT id,kind,reference,DATE_FORMAT(day,'%Y-%m-%d') date FROM dokumen_penjualan WHERE unit_code=? ORDER BY id DESC LIMIT 200",
				[a.unit],
			);
			const requested = (req.query as { event?: string }).event;
			const event = requested === undefined ? undefined : id(requested);
			if (event && !result.documents.some((row) => row.id === event)) {
				const [selected] = await db.query(
					"SELECT id,kind,reference,DATE_FORMAT(day,'%Y-%m-%d') date FROM dokumen_penjualan WHERE unit_code=? AND id=?",
					[a.unit, event],
				);
				if (selected) result.documents.push(selected);
			}
			result.openMonths = await db.query("SELECT month_key FROM periode_akuntansi WHERE closed=0 ORDER BY month_key");
			return result;
		}),
	);
	app.get("/sales/reports", (req) =>
		run(req, "sales.read", async (db, a) => {
			const day = date((req.query as { asOf: string }).asOf);
			const aging = await db.query(
				"SELECT i.id,d.reference,c.name customer,i.net+i.tax total,SUM(t.delta) outstanding,DATE_FORMAT(i.due,'%Y-%m-%d') due,GREATEST(DATEDIFF(?,i.due),0) days_overdue FROM faktur_penjualan i JOIN pelanggan c ON c.id=i.customer_id JOIN dokumen_penjualan d ON d.id=i.id JOIN mutasi_piutang t ON t.invoice_id=i.id JOIN dokumen_penjualan h ON h.id=t.doc_id WHERE d.unit_code=? AND h.day<=? GROUP BY i.id ORDER BY i.due,i.id",
				[day, a.unit, day],
			);
			const funds = await db.query(
				"SELECT f.kind,COALESCE(c.name,'Belum teridentifikasi') customer,SUM(t.delta) balance FROM mutasi_dana_pelanggan t JOIN dana_pelanggan f ON f.id=t.fund_id LEFT JOIN pelanggan c ON c.id=f.customer_id JOIN dokumen_penjualan d ON d.id=t.doc_id WHERE d.unit_code=? AND d.day<=? GROUP BY f.kind,c.id",
				[a.unit, day],
			);
			const ledger = await db.query(
				"SELECT m.code,m.name,SUM(l.debit) debit,SUM(l.credit) credit FROM jurnal_baris l JOIN data_induk m ON m.id=l.account_id JOIN jurnal j ON j.id=l.journal_id JOIN pencatatan_transaksi e ON e.id=j.event_id LEFT JOIN dokumen_penjualan d ON d.id=e.sale_id LEFT JOIN mutasi_bank b ON b.id=e.bank_tx_id LEFT JOIN kas_bank k ON k.id=b.bank_id WHERE (d.unit_code=? OR (k.unit_code=? AND b.direction IN ('in','refund'))) AND j.effective_date<=? GROUP BY m.id ORDER BY m.code",
				[a.unit, a.unit, day],
			);
			const fulfillment = await db.query(
				`SELECT o.reference,l.qty,m.code item,h.reserved,h.pending_delivery,h.disputed,h.controlled,h.cancelled,h.billed FROM riwayat_pemenuhan_pesanan h JOIN rincian_pesanan_penjualan l ON l.id=h.line_id JOIN dokumen_penjualan o ON o.id=l.order_id JOIN kontrak_penjualan k ON k.id=l.contract_id JOIN data_induk m ON m.id=k.item_id WHERE o.unit_code=? AND h.doc_id=(SELECT MAX(z.doc_id) FROM riwayat_pemenuhan_pesanan z JOIN dokumen_penjualan d ON d.id=z.doc_id WHERE z.line_id=l.id AND d.day<=?) ORDER BY l.id DESC`,
				[a.unit, day],
			);
			const showBank =
				a.permissions.includes("finance.read") ||
				a.permissions.includes("post");
			const cash = showBank
				? await db.query(
						"SELECT b.reference,b.direction,b.amount,k.code bank,DATE_FORMAT(b.posting_date,'%Y-%m-%d') date FROM mutasi_bank b JOIN kas_bank k ON k.id=b.bank_id WHERE k.unit_code=? AND b.direction IN ('in','refund') AND b.posting_date<=? ORDER BY b.posting_date DESC,b.id DESC",
						[a.unit, day],
					)
				: [];
			return {
				day,
				aging,
				funds: showBank ? funds : [],
				ledger: showBank ? ledger : [],
				fulfillment,
				cash,
			};
		}),
	);
}
