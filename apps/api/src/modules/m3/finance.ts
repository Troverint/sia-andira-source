import { independentRecipient, voucherContainsOwnSalary } from "./payroll-access.ts";
import type { Pool } from "mariadb";
import {
	audit,
	body,
	fail,
	id,
	str,
	version,
	type Actor,
} from "../../core/foundation.ts";
import {
	cents,
	date,
	decimal,
	master,
	reference,
	rows,
} from "../purchase/common.ts";
import {
	commandToken,
	checkEmptyCommand,
	key,
	lockPeriod,
	scoped,
	writeJournal,
	type App,
	type DB,
	type Input,
} from "./shared.ts";

const liabilityAccounts: Record<string, string> = {
	AP: "2101",
	SALARY: "2201",
	DEDUCTION: "2202",
};
export async function bank(db: DB, a: Actor, key: number) {
	const [r] = await db.query(
		"SELECT * FROM kas_bank WHERE id=? AND unit_code=? FOR UPDATE",
		[key, a.unit],
	);
	if (!r) fail(404, "Rekening perusahaan tidak ditemukan.");
	return r;
}
async function lineContext(db: DB, a: Actor, line: number) {
	const [p] = await db.query(
		`SELECT l.*,v.bank_id,v.state,v.version,emp.user_id AS recipient FROM rincian_voucher_pembayaran l
    JOIN voucher_pembayaran v ON v.id=l.voucher_id JOIN utang_piutang o ON o.id=l.open_item_id
    JOIN pencatatan_transaksi ev ON ev.id=o.event_id
    LEFT JOIN rincian_penggajian slip ON slip.run_id=ev.payroll_id AND slip.id=o.source_line AND o.kind='SALARY'
    LEFT JOIN karyawan emp ON emp.id=slip.employee_id
    WHERE l.id=? AND v.unit_code=? FOR UPDATE`,
		[line, a.unit],
	);
	if (!p) fail(404, "Baris voucher tidak ditemukan.");
	independentRecipient(a,p.recipient);
	return p;
}
async function openItem(db: DB, a: Actor, id: number) {
	const [r] = await db.query(
		"SELECT * FROM utang_piutang WHERE id=? AND unit_code=? FOR UPDATE",
		[id, a.unit],
	);
	if (!r || !liabilityAccounts[r.kind]) fail(404, "Kewajiban tidak tersedia.");
	return r;
}
export async function statement(
	db: DB,
	a: Actor,
	bankId: number,
	b: Input,
	release = 0n,
	sales = false,
) {
	const ref = reference(b.reference),
		day = date(b.date),
		evidence = str(b.evidence, 240),
		credit = b.direction === "opening" || b.direction === "in";
	if (
		b.direction !== "opening" &&
		b.direction !== "out" &&
		!(sales && ["in", "refund"].includes(String(b.direction)))
	)
		fail(422, "Arah mutasi tidak sah.");
	const payee = b.direction === "opening" ? null : str(b.payee),
		destination = b.direction === "opening" ? null : str(b.destination),
		amount = cents(b.amount);
	const [prior] = await db.query(
		"SELECT id,amount,payee,destination,direction,evidence,DATE_FORMAT(posting_date,'%Y-%m-%d') day FROM mutasi_bank WHERE bank_id=? AND reference=?",
		[bankId, ref],
	);
	if (prior) {
		if (
			prior.direction !== b.direction ||
			(sales && prior.evidence !== evidence) ||
			prior.amount !== decimal(amount) ||
			prior.day !== day ||
			prior.payee !== payee ||
			prior.destination !== destination
		)
			fail(409, "Referensi bank memiliki rincian berbeda.");
		if (release)
			await db.query(
				"UPDATE kas_bank SET reserved=reserved-CAST(? AS DECIMAL(18,2)) WHERE id=?",
				[decimal(release), bankId],
			);
		return prior.id as number;
	}
	await lockPeriod(db, day);
	if (
		b.direction === "opening" &&
		(
			await db.query(
				"SELECT id FROM mutasi_bank WHERE bank_id=? LIMIT 1",
				[bankId],
			)
		).length
	)
		fail(409, "Saldo awal hanya tersedia sebelum mutasi pertama.");
	await db.query(
		"UPDATE kas_bank SET book_balance=book_balance+CAST(? AS DECIMAL(18,2)),reserved=reserved-CAST(? AS DECIMAL(18,2)) WHERE id=?",
		[decimal(credit ? amount : -amount), decimal(release), bankId],
	);
	const tx = await db.query(
		"INSERT INTO mutasi_bank(bank_id,reference,direction,amount,posting_date,payee,destination,evidence,created_by) VALUES(?,?,?,?,?,?,?,?,?)",
		[
			bankId,
			ref,
			b.direction,
			decimal(amount),
			day,
			payee,
			destination,
			evidence,
			a.id,
		],
	);
	const evt = await db.query(
		"INSERT INTO pencatatan_transaksi(bank_tx_id) VALUES(?)",
		[tx.insertId],
	);
	await writeJournal(
		db,
		a.unit,
		Number(evt.insertId),
		day,
		new Map([
			["1111", credit ? amount : -amount],
			[
				b.direction === "in" ? "2301" : credit ? "3101" : "1119",
				credit ? -amount : amount,
			],
		]),
	);
	await audit(db, a, "bank.statement", `${bankId} ${ref}`);
	return Number(tx.insertId);
}
async function execute(
	db: DB,
	a: Actor,
	line: number,
	expected: number,
	command: string,
) {
	const [head] = await db.query(
		"SELECT v.bank_id FROM rincian_voucher_pembayaran l JOIN voucher_pembayaran v ON v.id=l.voucher_id WHERE l.id=? AND v.unit_code=?",
		[line, a.unit],
	);
	if (!head) fail(404, "Baris voucher tidak ditemukan.");
	const cash = await bank(db, a, head.bank_id),
		p = await lineContext(db, a, line);
	const [existing] = await db.query(
		"SELECT id,status FROM percobaan_pembayaran WHERE line_id=? AND command_key=?",
		[line, command],
	);
	if (existing) return { attemptId: existing.id, status: existing.status };
	if (p.version !== expected) fail(412, "Versi voucher berubah.");
	if (p.state !== "approved") fail(409, "Voucher belum disetujui.");
	const [active] = await db.query(
		"SELECT id FROM percobaan_pembayaran WHERE active_line=?",
		[line],
	);
	if (active)
		fail(409, "Percobaan aktif harus direkonsiliasi sebelum mengulang.");
	const item = await openItem(db, a, p.open_item_id),
		amount = cents(p.amount) - cents(p.settled, true);
	if (amount <= 0n) fail(409, "Baris voucher telah lunas.");
	await checkAvailableLiability(db, item, amount);
	if (
		cash.book_balance.startsWith("-") ||
		cents(cash.book_balance, true) - cents(cash.reserved, true) < amount
	)
		fail(409, "Dana tersedia tidak cukup.");
	await db.query(
		"UPDATE kas_bank SET reserved=reserved+CAST(? AS DECIMAL(18,2)) WHERE id=?",
		[decimal(amount), cash.id],
	);
	const created = await db.query(
		"INSERT INTO percobaan_pembayaran(line_id,command_key,claimed,created_by) VALUES(?,?,?,?)",
		[line, command, decimal(amount), a.id],
	);
	await audit(db, a, "payment.execute", String(created.insertId));
	return { attemptId: Number(created.insertId), status: "pending" };
}
export async function checkAvailableLiability(
	db: DB,
	item: { id: number; outstanding_amount: string },
	amount: bigint,
) {
	const [claims] = await db.query(
		"SELECT COALESCE(SUM(a.claimed),0) total FROM percobaan_pembayaran a JOIN rincian_voucher_pembayaran l ON l.id=a.line_id WHERE l.open_item_id=? AND a.active_line IS NOT NULL",
		[item.id],
	);
	if (cents(item.outstanding_amount, true) - cents(claims.total, true) < amount)
		fail(409, "Sisa kewajiban tersedia tidak cukup.");
}
async function checkSourceDate(
	db: DB,
	item: { event_id: number; kind: string; source_line: number },
	day: string,
) {
	const [source] = await db.query(
		"SELECT DATE_FORMAT(j.effective_date,'%Y-%m-%d') day FROM jurnal j WHERE j.event_id=?",
		[item.event_id],
	);
	if (["SALARY", "DEDUCTION"].includes(item.kind)) {
		const [later] = await db.query(
			"SELECT id FROM koreksi_penggajian WHERE line_id=? AND state='posted' AND posting_date>? LIMIT 1",
			[item.source_line, day],
		);
		if (later) fail(422, "Tanggal penyelesaian mendahului koreksi slip.");
	}
	if (!source || source.day > day)
		fail(422, "Tanggal penyelesaian mendahului pencatatan kewajiban.");
}
async function reconcile(db: DB, a: Actor, attempt: number, b: Input) {
	const outcome = str(b.outcome),
		evidence = str(b.evidence, 240);
	if (!["unknown", "failed", "succeeded"].includes(outcome))
		fail(422, "Status hasil tidak sah.");
	const [head] = await db.query(
		"SELECT v.bank_id,t.line_id FROM percobaan_pembayaran t JOIN rincian_voucher_pembayaran l ON l.id=t.line_id JOIN voucher_pembayaran v ON v.id=l.voucher_id WHERE t.id=? AND v.unit_code=?",
		[attempt, a.unit],
	);
	if (!head) fail(404, "Percobaan tidak ditemukan.");
	const cash = await bank(db, a, head.bank_id),
		p = await lineContext(db, a, head.line_id);
	const [t] = await db.query(
		"SELECT * FROM percobaan_pembayaran WHERE id=? FOR UPDATE",
		[attempt],
	);
	const [done] = await db.query(
		"SELECT s.id,e.id event_id,x.reference,DATE_FORMAT(x.posting_date,'%Y-%m-%d') day,DATE_FORMAT(COALESCE(s.posting_date,x.posting_date),'%Y-%m-%d') settlement_day,x.amount,x.payee,x.destination FROM pembayaran s JOIN mutasi_bank x ON x.id=s.bank_tx_id JOIN pencatatan_transaksi e ON e.settlement_id=s.id WHERE s.attempt_id=?",
		[attempt],
	);
	if (done) {
		if (
			outcome !== "succeeded" ||
			done.reference !== reference(b.reference) ||
			done.day !== date(b.date) ||
			done.settlement_day !== date(b.settlementDate || b.date) ||
			done.amount !== decimal(cents(b.amount)) ||
			done.payee !== str(b.payee) ||
			done.destination !== str(b.destination)
		)
			fail(409, "Hasil percobaan sudah dibukukan dengan bukti lain.");
		return { status: t.status, settlementId: done.id, eventId: done.event_id };
	}
	if (t.status === "failed") {
		if (outcome === "failed") return { status: t.status };
		fail(409, "Percobaan gagal sudah ditutup.");
	}
	if (outcome === "unknown") {
		await db.query(
			"UPDATE percobaan_pembayaran SET status='unknown',evidence=? WHERE id=?",
			[evidence, attempt],
		);
		await audit(
			db,
			a,
			"payment.unknown",
			`${attempt} ${evidence.slice(0, 200)}`,
		);
		return { status: "unknown" };
	}
	if (outcome === "failed") {
		await db.query(
			"UPDATE kas_bank SET reserved=reserved-CAST(? AS DECIMAL(18,2)) WHERE id=?",
			[t.claimed, cash.id],
		);
		await db.query(
			"UPDATE percobaan_pembayaran SET status='failed',evidence=? WHERE id=?",
			[evidence, attempt],
		);
		await audit(
			db,
			a,
			"payment.failed",
			`${attempt} ${evidence.slice(0, 200)}`,
		);
		return { status: "failed" };
	}
	const item = await openItem(db, a, p.open_item_id),
		amount = cents(b.amount),
		claim = cents(t.claimed),
		bankDay = date(b.date),
		day = date(b.settlementDate || b.date);
	if (day < bankDay) fail(422, "Tanggal penyelesaian mendahului bukti bank.");
	if (str(b.payee) !== p.payee || str(b.destination) !== p.destination)
		fail(422, "Tujuan bukti bank berbeda dari voucher.");
	if (amount > claim || amount > cents(item.outstanding_amount, true))
		fail(409, "Hasil bank melebihi reservasi atau sisa kewajiban.");
	await checkSourceDate(db, item, day);
	await lockPeriod(db, day);
	const tx = await statement(db, a, cash.id, { ...b, direction: "out" }, claim);
	return settle(db, a, p.id, t.id, tx, item, amount, claim, evidence, day);
}
async function settle(
	db: DB,
	a: Actor,
	line: number,
	attempt: number,
	tx: number,
	item: { id: number; kind: string },
	amount: bigint,
	claim: bigint,
	evidence: string,
	day: string,
) {
	const [capacity] = await db.query(
		"SELECT t.amount,COALESCE(SUM(s.amount),0) allocated FROM mutasi_bank t LEFT JOIN pembayaran s ON s.bank_tx_id=t.id WHERE t.id=? GROUP BY t.id,t.amount",
		[tx],
	);
	if (
		!capacity ||
		cents(capacity.allocated, true) + amount > cents(capacity.amount)
	)
		fail(409, "Nominal melebihi sisa mutasi bank yang belum dialokasikan.");
	const s = await db.query(
		"INSERT INTO pembayaran(attempt_id,bank_tx_id,open_item_id,amount,posting_date) VALUES(?,?,?,?,?)",
		[attempt, tx, item.id, decimal(amount), day],
	);
	const evt = await db.query(
			"INSERT INTO pencatatan_transaksi(settlement_id) VALUES(?)",
			[s.insertId],
		),
		eventId = Number(evt.insertId);
	await writeJournal(
		db,
		a.unit,
		eventId,
		day,
		new Map([
			[liabilityAccounts[item.kind], amount],
			["1119", -amount],
		]),
	);
	await db.query(
		"UPDATE utang_piutang SET outstanding_amount=outstanding_amount-CAST(? AS DECIMAL(18,2)) WHERE id=?",
		[decimal(amount), item.id],
	);
	await db.query(
		"UPDATE rincian_voucher_pembayaran SET settled=settled+CAST(? AS DECIMAL(18,2)) WHERE id=?",
		[decimal(amount), line],
	);
	const status = amount === claim ? "succeeded" : "partial";
	await db.query("UPDATE percobaan_pembayaran SET status=?,evidence=? WHERE id=?", [
		status,
		evidence,
		attempt,
	]);
	await audit(db, a, "payment.settle", `${attempt} ${tx} ${status}`);
	return { status, settlementId: Number(s.insertId), eventId };
}
async function allocateClearing(
	db: DB,
	a: Actor,
	tx: number,
	line: number,
	evidence: string,
	effective?: unknown,
	requested?: unknown,
) {
	const [movement] = await db.query(
		`SELECT t.*,DATE_FORMAT(t.posting_date,'%Y-%m-%d') day FROM mutasi_bank t
 JOIN kas_bank b ON b.id=t.bank_id WHERE t.id=? AND b.unit_code=? AND t.direction='out'`,
		[tx, a.unit],
	);
	if (!movement) fail(404, "Mutasi keluar tidak tersedia.");
	await bank(db, a, movement.bank_id);
	const [existing] = await db.query(
		"SELECT s.id,x.line_id,e.id event_id,DATE_FORMAT(s.posting_date,'%Y-%m-%d') day,s.amount FROM pembayaran s JOIN percobaan_pembayaran x ON x.id=s.attempt_id JOIN pencatatan_transaksi e ON e.settlement_id=s.id WHERE s.bank_tx_id=? AND x.line_id=?",
		[tx, line],
	);
	if (existing) {
		if (
			existing.line_id !== line ||
			(effective && date(effective) !== existing.day) ||
			(requested && decimal(cents(requested)) !== existing.amount)
		)
			fail(409, "Mutasi telah dialokasikan ke baris lain.");
		return {
			status: "succeeded",
			settlementId: existing.id,
			eventId: existing.event_id,
		};
	}
	const p = await lineContext(db, a, line);
	if (
		p.bank_id !== movement.bank_id ||
		p.state !== "approved" ||
		p.payee !== movement.payee ||
		p.destination !== movement.destination
	)
		fail(422, "Sumber dan tujuan mutasi berbeda dari voucher disetujui.");
	const [active] = await db.query(
		"SELECT id FROM percobaan_pembayaran WHERE active_line=?",
		[line],
	);
	if (active) fail(409, "Gunakan rekonsiliasi atas percobaan aktif.");
	const [used] = await db.query(
		"SELECT COALESCE(SUM(amount),0) amount FROM pembayaran WHERE bank_tx_id=?",
		[tx],
	);
	const available = cents(movement.amount) - cents(used.amount, true);
	const item = await openItem(db, a, p.open_item_id),
		amount = requested ? cents(requested) : available;
	if (amount <= 0n || amount > available)
		fail(409, "Nominal melebihi sisa mutasi yang belum dialokasikan.");
	if (amount > cents(p.amount) - cents(p.settled, true))
		fail(409, "Mutasi melebihi sisa voucher.");
	await checkAvailableLiability(db, item, amount);
	const day = effective ? date(effective) : movement.day;
	if (day < movement.day)
		fail(422, "Tanggal penyelesaian mendahului bukti bank.");
	await checkSourceDate(db, item, day);
	await lockPeriod(db, day);
	const t = await db.query(
		"INSERT INTO percobaan_pembayaran(line_id,command_key,claimed,created_by) VALUES(?,?,?,?)",
		[line, `clearing-${tx}`, decimal(amount), a.id],
	);
	return settle(
		db,
		a,
		line,
		Number(t.insertId),
		tx,
		item,
		amount,
		amount,
		evidence,
		day,
	);
}
export function financeRoutes(app: App, pool: Pool) {
	const run = scoped(pool);
	app.get("/finance", (req) =>
		run(req, "finance.read", async (db, a) => {
			const banks = await db.query(
				"SELECT id,code,name,book_balance,reserved,book_balance-reserved available FROM kas_bank WHERE unit_code=? ORDER BY code",
				[a.unit],
			);
			const liabilities = await db.query(
				`SELECT o.id,o.kind,o.original_amount,o.adjustment_amount,o.outstanding_amount,COALESCE(p.reference,CONCAT('Payroll ',r.month_key,' ',r.kind)) source,p.vendor_id,l.employee_id,
    CASE WHEN o.kind='SALARY' AND emp.user_id=? THEN 1 ELSE 0 END is_self,
    CASE o.kind WHEN 'AP' THEN m.name WHEN 'SALARY' THEN emp.name ELSE 'Penerima setoran potongan' END payee,p.id purchase_id,r.id payroll_id
   FROM utang_piutang o JOIN pencatatan_transaksi e ON e.id=o.event_id LEFT JOIN dokumen_pengadaan p ON p.id=e.purchase_id LEFT JOIN data_induk m ON m.id=p.vendor_id
   LEFT JOIN penggajian r ON r.id=e.payroll_id LEFT JOIN rincian_penggajian l ON l.id=o.source_line AND l.run_id=r.id LEFT JOIN karyawan emp ON emp.id=l.employee_id
   WHERE o.unit_code=? AND o.kind IN('AP','SALARY','DEDUCTION') AND (p.id IS NOT NULL OR r.id IS NOT NULL) ORDER BY o.id DESC`,
				[a.id, a.unit],
			);
			const vouchers = await db.query(
				`SELECT v.id,v.reference,v.state,v.version,v.bank_id,v.created_by,
       ${voucherContainsOwnSalary} AS is_self FROM voucher_pembayaran v WHERE v.unit_code=? ORDER BY v.id DESC`,
    [a.id,a.unit],
			);
			const lines = await db.query(
				`SELECT l.id,l.voucher_id,l.open_item_id,l.payee,l.amount,l.settled,CONCAT('••••',RIGHT(l.destination,4)) destination FROM rincian_voucher_pembayaran l JOIN voucher_pembayaran v ON v.id=l.voucher_id WHERE v.unit_code=? ORDER BY l.id`,
				[a.unit],
			);
			const attempts = await db.query(
				`SELECT a.id,a.line_id,a.status,a.claimed,s.id settlement_id,s.amount,j.id journal_id FROM percobaan_pembayaran a JOIN rincian_voucher_pembayaran l ON l.id=a.line_id
    JOIN voucher_pembayaran v ON v.id=l.voucher_id LEFT JOIN pembayaran s ON s.attempt_id=a.id LEFT JOIN pencatatan_transaksi e ON e.settlement_id=s.id
    LEFT JOIN jurnal j ON j.event_id=e.id WHERE v.unit_code=? ORDER BY a.id DESC`,
				[a.unit],
			);
			const statements = await db.query(
				`SELECT x.id,x.reference,x.direction,x.amount,DATE_FORMAT(x.posting_date,'%Y-%m-%d') date,b.code bank,
   CAST(COALESCE(s.allocations,0) AS DOUBLE) allocations,CASE WHEN x.direction='out' THEN x.amount-COALESCE(s.allocated,0) ELSE 0 END clearing,j.id journal_id
   FROM mutasi_bank x JOIN kas_bank b ON b.id=x.bank_id LEFT JOIN (SELECT bank_tx_id,COUNT(*) allocations,SUM(amount) allocated FROM pembayaran GROUP BY bank_tx_id) s ON s.bank_tx_id=x.id
   LEFT JOIN pencatatan_transaksi e ON e.bank_tx_id=x.id LEFT JOIN jurnal j ON j.event_id=e.id WHERE b.unit_code=? ORDER BY x.id DESC`,
				[a.unit],
			);
			const destinations = await db.query(
				"SELECT id,kind,payee,vendor_id,employee_id,CONCAT('••••',RIGHT(destination,4)) masked FROM tujuan_pembayaran WHERE unit_code=? ORDER BY payee",
				[a.unit],
			);
			const employees = await db.query(
				"SELECT id,name,number FROM karyawan WHERE unit_code=? AND (user_id IS NULL OR user_id<>?) ORDER BY number",
				[a.unit,a.id],
			);
			return {
				banks,
				liabilities,
				vouchers,
				lines,
				attempts,
				statements,
				destinations,
				employees,
			};
		}),
	);
	app.post("/finance/banks", (req) =>
		run(req, "finance.config", async (db, a) => {
			const b = body(req),
				code = reference(b.code);
			if (code.length > 32) fail(422, "Kode rekening maksimal 32 karakter.");
			const r = await db.query(
				"INSERT INTO kas_bank(unit_code,code,name) VALUES(?,?,?)",
				[a.unit, code, str(b.name, 100)],
			);
			return { id: Number(r.insertId) };
		}),
	);
	app.post("/finance/bank-transactions", (req) =>
		run(req, "finance.reconcile", async (db, a) => {
			const b = body(req);
			const account = await bank(db, a, id(b.bankId));
			return { id: await statement(db, a, account.id, b) };
		}),
	);
	app.post("/finance/destinations", (req) =>
		run(req, "finance.reconcile", async (db, a) => {
			const b = body(req),
				kind = str(b.kind);
			if (!liabilityAccounts[kind]) fail(422, "Jenis kewajiban tidak sah.");
			let vendor = null,
				employee = null,
				payee: string;
			if (kind === "AP") {
				vendor = (await master(db, a, b.vendorId, "party")).id;
				const [m] = await db.query(
					"SELECT name FROM data_induk WHERE id=?",
					[vendor],
				);
				payee = m.name;
			} else if (kind === "SALARY") {
				const [e] = await db.query(
					"SELECT id,name,user_id FROM karyawan WHERE id=? AND unit_code=?",
					[id(b.employeeId), a.unit],
				);
				if (!e) fail(404, "Karyawan tidak ditemukan.");
				independentRecipient(a,e.user_id);
				employee = e.id;
				payee = e.name;
			} else payee = str(b.payee);
			const r = await db.query(
				"INSERT INTO tujuan_pembayaran(unit_code,kind,vendor_id,employee_id,payee,destination,verified_by) VALUES(?,?,?,?,?,?,?)",
				[a.unit, kind, vendor, employee, payee, str(b.destination), a.id],
			);
			await audit(db, a, "finance.destination", String(r.insertId));
			return { id: Number(r.insertId) };
		}),
	);
	app.post("/finance/payment-vouchers", (req) =>
		run(req, "finance.write", async (db, a) => {
			const b = body(req),
				account = await bank(db, a, id(b.bankId)),
				ref = reference(b.reference);
			const r = await db.query(
				"INSERT INTO voucher_pembayaran(unit_code,bank_id,reference,created_by) VALUES(?,?,?,?)",
				[a.unit, account.id, ref, a.id],
			);
			for (const l of rows(b.lines)) {
				const item = await openItem(db, a, id(l.itemId)),
					amount = cents(l.amount);
				if (amount > cents(item.outstanding_amount, true))
					fail(409, "Jumlah melebihi sisa kewajiban.");
				const [source] = await db.query(
					`SELECT p.vendor_id,l.employee_id,emp.user_id FROM pencatatan_transaksi e LEFT JOIN dokumen_pengadaan p ON p.id=e.purchase_id LEFT JOIN data_induk m ON m.id=p.vendor_id
     LEFT JOIN rincian_penggajian l ON l.run_id=e.payroll_id AND l.id=? LEFT JOIN karyawan emp ON emp.id=l.employee_id WHERE e.id=?`,
					[item.source_line, item.event_id],
				);
				if(item.kind==="SALARY")independentRecipient(a,source?.user_id);
				const [target] = await db.query(
					"SELECT * FROM tujuan_pembayaran WHERE id=? AND unit_code=? AND kind=?",
					[id(l.destinationId), a.unit, item.kind],
				);
				if (
					!target ||
					(item.kind === "AP" && target.vendor_id !== source?.vendor_id) ||
					(item.kind === "SALARY" && target.employee_id !== source?.employee_id)
				)
					fail(422, "Rekening tujuan belum terverifikasi untuk kewajiban ini.");
				await db.query(
					"INSERT INTO rincian_voucher_pembayaran(voucher_id,open_item_id,payee,destination,amount) VALUES(?,?,?,?,?)",
					[
						r.insertId,
						item.id,
						target.payee,
						target.destination,
						decimal(amount),
					],
				);
			}
			await audit(db, a, "payment.create", ref);
			return { id: Number(r.insertId), version: 1 };
		}),
	);
	app.post("/finance/payment-vouchers/:id/approve", (req) =>
		run(req, "finance.approve", async (db, a) => {
			const [v] = await db.query(
				`SELECT v.id,v.created_by,v.state,v.version,${voucherContainsOwnSalary} AS is_self
       FROM voucher_pembayaran v WHERE v.unit_code=? AND v.id=? FOR UPDATE`,
    [a.id,a.unit,key(req)],
			);
			if (!v) fail(404, "Voucher tidak ditemukan.");
			if(Number(v.is_self))fail(403,"Anda penerima gaji dalam voucher ini. Minta Manajemen lain meninjau voucher pembayaran.");
			if (v.version !== version(req)) fail(412, "Versi voucher berubah.");
			if (v.state !== "submitted" || v.created_by === a.id)
				fail(409, "Voucher memerlukan persetujuan pengguna lain.");
			await db.query(
				"UPDATE voucher_pembayaran SET state='approved',version=version+1 WHERE id=?",
				[v.id],
			);
			await audit(
				db,
				a,
				"payment.approve",
				`${v.id} ${str(body(req).note, 150)}`,
			);
			return { state: "approved", version: v.version + 1 };
		}),
	);
	app.post("/finance/payment-voucher-lines/:id/execute", (req) =>
		run(req, "finance.write", (db, a) => {
			checkEmptyCommand(req.body);
			return execute(
				db,
				a,
				key(req),
				version(req),
				commandToken(req.headers["idempotency-key"]),
			);
		}),
	);
	app.post("/finance/bank-transactions/:id/allocate", (req) =>
		run(req, "finance.reconcile", (db, a) => {
			const b = body(req);
			return allocateClearing(
				db,
				a,
				key(req),
				id(b.lineId),
				str(b.evidence, 240),
				b.settlementDate,
				b.amount,
			);
		}),
	);
	app.post("/finance/payment-attempts/:id/reconcile", (req) =>
		run(req, "finance.reconcile", async (db, a) => {
			const b = body(req);
			return reconcile(db, a, key(req), b);
		}),
	);
}
