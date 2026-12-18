import { demoRoles } from "../../../../shared/demo-accounts.ts";
import { digest } from "./password.ts";
import {
	sessionToken,
	actor,
	body,
	str,
	fail,
	transaction,
} from "../core/foundation.ts";
import { bytesToHex } from "@noble/hashes/utils";

// Public demo roles are independent of any personal or staff account.
export function authentication(app, pool) {
	app.get("/auth/demo-accounts", () => ({
		roles: demoRoles,
		unitCount: 2,
		shared: true,
	}));
	app.post("/auth/login", async (req, reply) => {
		const input = body(req);
		const role = input.demoRole;
		if (Object.keys(input).length !== 1 || !demoRoles.includes(role))
			fail(403, "Pilih salah satu kartu akun demo.");
const token = bytesToHex(crypto.getRandomValues(new Uint8Array(32)));
		const db = pool.database;
		const result = await db.batch([
			db.prepare(
				"DELETE FROM sessions WHERE expires_at<=CURRENT_TIMESTAMP OR revoked=1",
			),
			db
				.prepare(
					"INSERT INTO sessions(token_hash,user_id,role_code,unit_code,expires_at) SELECT ?,u.id,g.role_code,g.unit_code,datetime('now','+8 hours') FROM users u JOIN user_roles g ON u.id=g.user_id WHERE u.active=1 AND u.email=? AND g.role_code=? AND g.unit_code='PKS'",
				)
				.bind(digest(req.salesPartner?"sales-partner:"+token:token), role + "@andira.test", role),
		]);
		if (result[1].meta.changes !== 1) fail(403, "Akun latihan belum aktif.");
		if (req.pagesClient) return { ok: true, session: token };
		reply.header(
			"Set-Cookie",
			"andira_session=" +
				token +
				"; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800" + (req.secure ? "; Secure" : ""),
		);
		return { ok: true };
	});
	app.get("/auth/me", (req) => {
		if (!sessionToken(req)) fail(401, "Silakan masuk kembali.");
		return transaction(pool, async (db) => {
			const a = await actor(db, req);
			return {
				...a,
				assignments: await db.query(
					"SELECT role_code role,unit_code unit FROM user_roles WHERE user_id=?",
					[a.id],
				),
			};
		});
	});
	app.post("/auth/active-role", async (req) => {
		const { role, unit } = body(req);
		const result = await pool.database
			.prepare(
				"UPDATE sessions SET role_code=?,unit_code=? WHERE token_hash=? AND revoked=0 AND expires_at>CURRENT_TIMESTAMP AND EXISTS (SELECT 1 FROM user_roles g WHERE g.user_id=sessions.user_id AND g.role_code=? AND g.unit_code=?)",
			)
			.bind(str(role), str(unit), digest(sessionToken(req)), role, unit)
			.run();
		if (!result.meta.changes) fail(403, "Penugasan tidak tersedia.");
		return { ok: true };
	});
	app.post("/auth/password", () =>
		fail(403, "Akun latihan tidak menggunakan sandi pribadi."),
	);
	app.post("/auth/logout", async (req, reply) => {
		await pool.database
			.prepare("DELETE FROM sessions WHERE token_hash=?")
			.bind(digest(sessionToken(req)))
			.run();
		if (req.pagesClient) return { ok: true };
		reply.header(
			"Set-Cookie",
			"andira_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0" + (req.secure ? "; Secure" : ""),
		);
		return { ok: true };
	});
}
