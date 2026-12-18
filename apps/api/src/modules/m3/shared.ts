import type { FastifyInstance, FastifyRequest } from "fastify";
import type { Pool, PoolConnection } from "mariadb";
import {
	actor,
	fail,
	id,
	str,
	transaction,
	type Actor,
} from "../../core/foundation.ts";
import { decimal } from "../purchase/common.ts";
export type DB = PoolConnection;
export type Input = Record<string, unknown>;
export function scoped(pool: Pool) {
	return <T>(
		req: FastifyRequest,
		permission: string,
		fn: (db: DB, a: Actor) => Promise<T>,
	) =>
		transaction(pool, async (db) => fn(db, await actor(db, req, permission)));
}
export type App = FastifyInstance;
export const key = (req: FastifyRequest) =>
	id((req.params as { id: string }).id);
export async function lockPeriod(db: DB, day: string) {
	const [p] = await db.query(
		"SELECT closed FROM accounting_periods WHERE month_key=? LOCK IN SHARE MODE",
		[day.slice(0, 7)],
	);
	if (!p || p.closed) fail(409, "Periode akuntansi belum terbuka.");
}
export function checkEmptyCommand(input: unknown) {
	if (
		input !== undefined &&
		(!input ||
			typeof input !== "object" ||
			Array.isArray(input) ||
			Object.keys(input).length)
	)
		fail(422, "Perintah memakai dokumen yang telah disetujui.");
}
export function commandToken(input: unknown) {
	const token = str(input, 96);
	if (!/^[A-Za-z0-9._:-]+$/.test(token))
		fail(422, "Kunci permintaan tidak sah.");
	return token;
}
export async function writeJournal(
	db: DB,
	unit: string,
	event: number,
	day: string,
	legs: Map<string, bigint>,
) {
	const entries = [...legs].filter(([, n]) => n !== 0n);
	if (!entries.length || entries.reduce((acc, [, n]) => acc + n, 0n) !== 0n)
		fail(409, "Jurnal tidak seimbang.");
	const journal = await db.query(
		"INSERT INTO journal_entries(event_id,effective_date) VALUES(?,?)",
		[event, day],
	);
	for (const [i, [code, n]] of entries.entries()) {
		const [account] = await db.query(
			"SELECT id FROM master_records WHERE unit_code=? AND kind='account' AND code=? AND active=1 LOCK IN SHARE MODE",
			[unit, code],
		);
		if (!account) fail(422, `Akun ${code} belum aktif.`);
		await db.query("INSERT INTO journal_lines VALUES(?,?,?,?,?)", [
			journal.insertId,
			i + 1,
			account.id,
			decimal(n > 0n ? n : 0n),
			decimal(n < 0n ? -n : 0n),
		]);
	}
	return Number(journal.insertId);
}
export function addLeg(
	legs: Map<string, bigint>,
	account: string,
	value: bigint,
) {
	legs.set(account, (legs.get(account) ?? 0n) + value);
}
