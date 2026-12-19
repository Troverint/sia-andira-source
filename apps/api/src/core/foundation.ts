const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
import type { FastifyRequest } from "fastify";
import type { Pool, PoolConnection } from "mariadb";
import { digest } from "../auth/password.ts";
export type Actor = {
	id: number;
	role: string;
	unit: string;
	name: string;
	permissions: string[];
};
export function fail(statusCode: number, message: string): never {
	throw Object.assign(new Error(message), { statusCode });
}
export async function transaction<T>(
	pool: Pool,
	fn: (db: PoolConnection) => Promise<T>,
) {
	for (let attempt = 0; ; attempt++) {
		try {
			return await applyTransaction(pool, fn);
		} catch (e) {
			if (
				attempt >= 2 ||
				![1205, 1213].includes((e as { errno: number }).errno)
			)
				throw e;
		}
		await delay(15 * (attempt + 1));
	}
}
async function applyTransaction<T>(
	pool: Pool,
	fn: (db: PoolConnection) => Promise<T>,
) {
	const db = await pool.getConnection();
	try {
		await db.query("SET TRANSACTION ISOLATION LEVEL READ COMMITTED");
		await db.beginTransaction();
		const value = await fn(db);
		await db.commit();
		return value;
	} catch (e) {
		await db.rollback();
		throw e;
	} finally {
		db.release();
	}
}
export function sessionToken(req: Pick<FastifyRequest, "headers"> & { pagesClient?: boolean }) {
	if (req.pagesClient) {
		const value = req.headers["x-andira-session"];
		return typeof value === "string" && /^[0-9a-f]{64}$/.test(value) ? ((req as {salesPartner?:boolean}).salesPartner?"sales-partner:":"")+value : "";
	}
	return (
		/(?:^|;\s*)andira_session=([0-9a-f]{64})(?=;|$)/.exec(
			req.headers.cookie || "",
		)?.[1] || ""
	);
}
export async function actor(
	db: PoolConnection,
	req: Pick<FastifyRequest, "headers">,
	permission?: string,
): Promise<Actor> {
	const [row] = await db.query(
		`SELECT u.id,u.name,s.role_code role,s.unit_code unit FROM sesi s
 JOIN pengguna u ON u.id=s.user_id AND u.active=1 JOIN peran_pengguna g ON g.user_id=u.id AND g.role_code=s.role_code AND g.unit_code=s.unit_code
 WHERE token_hash=? AND revoked=0 AND expires_at>UTC_TIMESTAMP() LOCK IN SHARE MODE`,
		[digest(sessionToken(req))],
	);
	if (!row) fail(401, "Silakan masuk kembali.");
	const rows = await db.query(
		"SELECT permission FROM hak_akses WHERE role_code=?",
		[row.role],
	);
	const permissions = rows.map((r: { permission: string }) => r.permission);
	if (permission && !permissions.includes(permission))
		fail(403, "Peran ini tidak memiliki izin.");
	if (permissions.includes("period")) {
		const missing = await db.query(
			"SELECT code FROM unit_kerja WHERE NOT EXISTS(SELECT 1 FROM peran_pengguna g WHERE g.unit_code=unit_kerja.code AND g.user_id=? AND g.role_code=?) LIMIT 1",
			[row.id, row.role],
		);
		if (missing.length) permissions.splice(permissions.indexOf("period"), 1);
	}
	if (permission && !permissions.includes(permission))
		fail(403, "Tindakan ini memerlukan penugasan seluruh unit.");
	return { ...row, permissions };
}
export function body(
	req: Pick<FastifyRequest, "body">,
): Record<string, unknown> {
	return (req.body && typeof req.body === "object" ? req.body : {}) as Record<
		string,
		unknown
	>;
}
export function str(value: unknown, max = 120) {
	if (typeof value !== "string" || !value.trim() || value.trim().length > max)
		fail(422, "Isian teks tidak valid.");
	return value.trim();
}
export function id(value: unknown) {
	const n = Number(value);
	if (!Number.isSafeInteger(n) || n < 1 || n > 4294967295)
		fail(422, "ID tidak valid.");
	return n;
}
export function version(req: Pick<FastifyRequest, "headers">) {
	const m = /^"(\d+)"$/.exec(String(req.headers["if-match"] || ""));
	if (!m) fail(428, "Versi dokumen diperlukan.");
	return id(m[1]);
}
export async function audit(
	db: PoolConnection,
	a: Actor,
	action: string,
	details: string,
	doc: number | null = null,
) {
	await db.query(
		"INSERT INTO log_audit(unit_code,actor_id,document_id,action,details,actor_role,document_version) VALUES(?,?,?,?,?,?,(SELECT version FROM dokumen WHERE id=?))",
		[a.unit, a.id, doc, action, details, a.role, doc],
	);
}
