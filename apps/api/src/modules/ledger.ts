import { claimRawLot } from "./production/chronology.ts";
import type { PoolConnection } from "mariadb";
import type { FastifyRequest } from "fastify";
import { digest } from "../auth/password.ts";
import {
	audit,
	body,
	fail,
	id,
	str,
	version,
	type Actor,
} from "../core/foundation.ts";

export async function lockDoc(db: PoolConnection, a: Actor, doc: number) {
	const [d] = await db.query(
		"SELECT *,DATE_FORMAT(effective_date,'%Y-%m') period FROM documents WHERE id=? AND unit_code=? FOR UPDATE",
		[doc, a.unit],
	);
	if (!d) fail(404, "Dokumen tidak ditemukan.");
	return d;
}
export async function postOpening(
	db: PoolConnection,
	a: Actor,
	req: Pick<FastifyRequest, "body" | "headers">,
	doc: number,
) {
	const key = str(req.headers["idempotency-key"], 96),
		expected = version(req);
	if (!/^[a-zA-Z0-9._:-]{1,96}$/.test(key))
		fail(422, "Kunci permintaan tidak valid.");
	if (Object.keys(body(req)).length)
		fail(422, "Posting memakai isi dokumen yang sudah disetujui.");
	const stamp = digest(JSON.stringify([doc, expected, "post"]));
	const [source] = await db.query(
		"SELECT DATE_FORMAT(effective_date,'%Y-%m') period FROM documents WHERE id=? AND unit_code=?",
		[doc, a.unit],
	);
	if (!source) fail(404, "Dokumen tidak ditemukan.");
	const [period] = await db.query(
		"SELECT closed FROM accounting_periods WHERE month_key=? LOCK IN SHARE MODE",
		[source.period],
	);
	const d = await lockDoc(db, a, doc);
	const [event] = await db.query(
		"SELECT e.id eventId,j.id journalId FROM posting_events e JOIN journal_entries j ON j.event_id=e.id WHERE document_id=?",
		[doc],
	);
	const [old] = await db.query(
		"SELECT request_hash FROM idempotency_requests WHERE actor_id=? AND request_key=?",
		[a.id, key],
	);
	if (old && old.request_hash !== stamp)
		fail(409, "Kunci permintaan telah digunakan dengan versi berbeda.");
	const receipt = (eventId: number, journalId: number) => ({
		documentId: doc,
		eventId,
		journalId,
		commandId: key,
		postingEventIds: [eventId],
		journalIds: [journalId],
		version: event ? d.version : d.version + 1,
	});
	if (event) {
		if (expected !== d.version - 1)
			fail(412, "Versi persetujuan tidak sesuai.");
		if (!old)
			await db.query("INSERT INTO idempotency_requests VALUES(?,?,?,?,?)", [
				a.id,
				doc,
				key,
				stamp,
				event.eventId,
			]);
		return receipt(event.eventId, event.journalId);
	}
	if (!period || period.closed || source.period !== d.period)
		fail(409, "Periode tidak terbuka.");
	if (d.state !== "approved") fail(409, "Dokumen perlu persetujuan.");
	if (d.version !== expected) fail(412, "Versi dokumen telah berubah.");
	const valid = await db.query(
		"SELECT id FROM master_records WHERE unit_code=? AND active=1 AND id IN (?,?,?,?) LOCK IN SHARE MODE",
		[a.unit, d.item_id, d.location_id, d.debit_id, d.credit_id],
	);
	if (valid.length !== 4) fail(422, "Master dokumen tidak aktif.");
	await claimRawLot(db, d.item_id, d.location_id, d.lot, null);
	const inserted = await db.query(
		"INSERT INTO posting_events(document_id) VALUES(?)",
		[doc],
	);
	const eventId = Number(inserted.insertId);
	await db.query(
		"INSERT INTO opening_stock_sources(item_id,location_id,lot,event_id) VALUES(?,?,?,?)",
		[d.item_id, d.location_id, d.lot, eventId],
	);
	await db.query(
		"INSERT INTO stock_movements(event_id,item_id,location_id,lot,qty,amount) VALUES(?,?,?,?,?,?)",
		[eventId, d.item_id, d.location_id, d.lot, d.qty, d.amount],
	);
	await db.query(
		"INSERT INTO stock_balances VALUES(?,?,?,?,?) ON DUPLICATE KEY UPDATE qty=qty+VALUES(qty),amount=amount+VALUES(amount)",
		[d.item_id, d.location_id, d.lot, d.qty, d.amount],
	);
	const journal = await db.query(
		"INSERT INTO journal_entries(event_id,effective_date) SELECT ?,effective_date FROM documents WHERE id=?",
		[eventId, doc],
	);
	const journalId = Number(journal.insertId);
	await db.query("INSERT INTO journal_lines VALUES(?,1,?,?,0),(?,2,?,0,?)", [
		journalId,
		d.debit_id,
		d.amount,
		journalId,
		d.credit_id,
		d.amount,
	]);
	await db.query(
		"UPDATE documents SET state='posted',version=version+1 WHERE id=?",
		[doc],
	);
	await db.query("INSERT INTO idempotency_requests VALUES(?,?,?,?,?)", [
		a.id,
		doc,
		key,
		stamp,
		eventId,
	]);
	await audit(db, a, "post", "Saldo awal diposting", doc);
	return receipt(eventId, journalId);
}
export function openingFields(b: Record<string, unknown>) {
	const date = str(b.date, 10),
		qty = str(b.qty, 19),
		amount = str(b.amount, 19);
	if (
		!/^\d{4}-\d{2}-\d{2}$/.test(date) ||
		Number.isNaN(Date.parse(date)) ||
		new Date(date).toISOString().slice(0, 10) !== date
	)
		fail(422, "Tanggal tidak valid.");
	if (
		!/^\d{1,15}(\.\d{1,3})?$/.test(qty) ||
		Number(qty) <= 0 ||
		!/^\d{1,16}(\.\d{1,2})?$/.test(amount) ||
		Number(amount) <= 0
	)
		fail(422, "Kuantitas atau nilai tidak valid.");
	return [
		date,
		id(b.itemId),
		id(b.locationId),
		str(b.lot, 60),
		qty,
		amount,
		id(b.debitId),
		id(b.creditId),
	];
}
export async function checkFields(
	db: PoolConnection,
	a: Actor,
	fields: (string | number)[],
) {
	const [, item, loc, , , , debit, credit] = fields;
	const rows = await db.query(
		"SELECT id,kind,code FROM master_records WHERE unit_code=? AND active=1 AND id IN (?,?,?,?) LOCK IN SHARE MODE",
		[a.unit, item, loc, debit, credit],
	);
	const found = new Map(
		rows.map((r: { id: number; kind: string }) => [r.id, r.kind]),
	);
	if (
		!rows.some(
			(r: { id: number; code: string }) => r.id === debit && r.code === "1101",
		) ||
		!rows.some(
			(r: { id: number; code: string }) => r.id === credit && r.code === "3101",
		)
	)
		fail(
			422,
			"Saldo awal memerlukan debit persediaan dan kredit ekuitas saldo awal.",
		);
	if (
		debit === credit ||
		found.get(item) !== "item" ||
		found.get(loc) !== "location" ||
		found.get(debit) !== "account" ||
		found.get(credit) !== "account"
	)
		fail(422, "Periksa item, lokasi, akun dan unit.");
}
