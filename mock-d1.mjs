import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";
export function database(filename=":memory:") {
	const db = new DatabaseSync(filename);
 db.exec("CREATE TABLE IF NOT EXISTS local_migrations(name TEXT PRIMARY KEY)");
	for (const sql of readdirSync("drizzle")
		.filter((x) => x.endsWith(".sql"))
		.sort())
		{
 if(db.prepare("SELECT 1 FROM local_migrations WHERE name=?").get(sql))continue;
 db.exec("BEGIN");
 try {
 db.exec(readFileSync("drizzle/" + sql, "utf8"));
 db.prepare("INSERT INTO local_migrations VALUES(?)").run(sql);
 db.exec("COMMIT");
 }catch(e){db.exec("ROLLBACK");throw e}
 }
	function prepare(q) {
		function bound(params) {
			const run = () => {
				try {
					const rows = db.prepare(q).all(...params);
					const meta = db
						.prepare("select changes() changes,last_insert_rowid() last_row_id")
						.get();
					return { results: rows, meta };
				} catch (e) {
					if (!q.startsWith("UPDATE status_demo"))
						console.error("SQL", q.slice(0, 280));
					throw e;
				}
			};
			return {
				bind: (...a) => bound(a),
				run,
				all: run,
				first: () => run().results[0] ?? null,
			};
		}
		return bound([]);
	}
	return {
		db,
		prepare,
		batch(items) {
			db.exec("BEGIN");
			try {
				const result = items.map((s) => s.run());
				db.exec("COMMIT");
				return result;
			} catch (e) {
				db.exec("ROLLBACK");
				throw e;
			}
		},
	};
}
