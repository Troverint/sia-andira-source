import metadata from "./metadata.json";
import fixture from "./fixture.json";

// Only trusted SQL templates from the portal pass through the dialect adapter.
// Values remain separate parameters, including the expandable IN lists.
const decimalScale = Object.assign(
	{},
	...Object.values(metadata).map((m) => m.decimals),
	{
		deposit_paid:2,
po_qty: 3,
		received: 3,
		stock_qty: 3,
		doc_qty: 3,
		raw_qty: 3,
		free: 3,
		stock_value: 2,
		doc_value: 2,
		booked: 2,
		transit: 3,
		control_qty: 3,
		outstanding: 2,
		allocated: 2,
		net_pay: 2,
		available: 2,
		limit_amount: 2,
	},
);
const columns = (t) => metadata[t].fields.map((k) => '"' + k + '"').join(",");
function statement(db, sql, args = []) {
	const p = db.prepare(sql);
	return args.length
		? p.bind(
				...args.map((x) =>
					x == null
						? null
						: typeof x === "boolean" || typeof x === "bigint"
							? Number(x)
							: x,
				),
			)
		: p;
}
export async function initialise(db) {
	const exists = () =>
		db.prepare("SELECT revision FROM status_demo WHERE id=1").first();
	if (await exists()) return;
	const steps = [
		db.prepare("INSERT INTO status_demo (id,revision) VALUES(1,0)"),
	];
	for (const [t, rows] of Object.entries(fixture)) {
		const values = metadata[t].fields
			.map((_, i) => "json_extract(value,'$[" + i + "]')")
			.join(",");
		steps.push(
			statement(
				db,
				"INSERT INTO " +
					t +
					" (" +
					columns(t) +
					") SELECT " +
					values +
					" FROM json_each(?)",
				[JSON.stringify(rows)],
			),
		);
	}
	steps.push(db.prepare(`INSERT INTO harga_item(unit_code,item_id,purpose,price)
 SELECT m.unit_code,m.id,CASE WHEN m.code IN ('CPO','PK') THEN 'sell' ELSE 'buy' END,
 CASE m.code WHEN 'CPO' THEN 16000 WHEN 'PK' THEN 7500 WHEN 'TBS' THEN 3000 WHEN 'OLI' THEN 45000 WHEN 'APD-HELM' THEN 40000 END
 FROM data_induk m WHERE m.kind='item' AND m.active=1 AND m.code IN ('CPO','PK','TBS','OLI','APD-HELM')
 AND NOT EXISTS (SELECT 1 FROM harga_item r WHERE r.item_id=m.id AND r.purpose=CASE WHEN m.code IN ('CPO','PK') THEN 'sell' ELSE 'buy' END)`));
	try {
		await db.batch(steps);
	} catch (e) {
		if (!(await exists())) throw e;
	} // Another tab may have seeded first.
}
function sqlite(sql) {
	return (
		sql
			.trim()
			.replace(/^INSERT IGNORE INTO/i, "INSERT OR IGNORE INTO")
			.replace(/<=>/g, " IS ")
			// SQL concatenation must propagate NULL, e.g. when a journal is not a payroll.
			.replace(/ROUND\(amount\//g, "ROUND(1.0*amount/")
			.replace(/\s+(?:LOCK IN SHARE MODE|FOR UPDATE)\b/gi, "")
			.replace(
				/DATE\(UTC_TIMESTAMP\(\)\+INTERVAL 7 HOUR\)/gi,
				"date('now','+7 hours')",
			)
			.replace(/UTC_TIMESTAMP\(6?\)/gi, "CURRENT_TIMESTAMP")
			.replace(/\bd.today\+INTERVAL 35 DAY/g, "date(d.today,'+35 days')")
			.replace(
				/DATE_SUB\(d.today,INTERVAL 12 MONTH\)/gi,
				"date(d.today,'-12 months')",
			)
			.replace(
				/DATE_ADD\(CONCAT\(\?,'-01'\),\s*INTERVAL 1 MONTH\)/gi,
				"date(?||'-01','+1 month')",
			)
			.replace(
				/LAST_DAY\(CONCAT\(\?,'-01'\)\)\+INTERVAL 1 DAY/g,
				"date(?||'-01','+1 month')",
			)
			.replace(
				/LAST_DAY\(CONCAT\(\?,'-01'\)\)/g,
				"date(?||'-01','+1 month','-1 day')",
			)
			.replace(
				/DATE_FORMAT\(([^']+?|date\(d\.today,'\+35 days'\)),'(%Y-%m(?:-%d)?)'\)/gi,
				"strftime('$2',$1)",
			)
			.replace(
				/DATEDIFF\((\?|date\('now','\+7 hours'\)),([\w.]+)\)/gi,
				"CAST(julianday($1)-julianday($2) AS INTEGER)",
			)
			.replace(/\bGREATEST\(/gi, "max(")
			.replace(/\bIF\(/gi, "iif(")
			.replace(
				/\bCONCAT\(([^()]+)\)/gi,
				(_, parts) => "(" + parts.split(",").join(" || ") + ")",
			)
			.replace(/\bRIGHT\(([\w.]+),(\d+)\)/gi, "substr($1,-$2)")
			.replace(/JSON_UNQUOTE\((JSON_EXTRACT\([^)]+\))\)/gi, "$1")
			.replace(/\bJSON_VALUE\(/gi, "json_extract(")
			.replace(/ AS (?:UNSIGNED|SIGNED)\)/gi, " AS INTEGER)")
			.replace(/ AS CHAR\)/gi, " AS TEXT)")
			.replace(/ AS DECIMAL\(\d+,\d+\)/gi, " AS NUMERIC")
			.replace(
				/GROUP_CONCAT\(DISTINCT (COALESCE\([^)]+\)) ORDER BY s.event_id SEPARATOR ', '\)/gi,
				"group_concat(DISTINCT $1)",
			)
			.replace(
				/\bON DUPLICATE KEY UPDATE (.+)$/i,
				(_, expr) =>
					"ON CONFLICT DO UPDATE SET " +
					expr.replace(/VALUES\((\w+)\)/g, "excluded.$1"),
			)
			.replace(
				/UPDATE batch_produksi b JOIN \((.+?)\) affected ON affected.batch_id=b.id SET b.state='returned',b.version=b.version\+1 WHERE b.state IN \('submitted','approved','final'\)/i,
				"UPDATE batch_produksi SET state='returned',version=version+1 WHERE state IN ('submitted','approved','final') AND id IN ($1)",
			)
	);
}
function normalize(row, sql) {
	for (const [k, v] of Object.entries(row)) {
		if (typeof v !== "number") continue;
		let scale = decimalScale[k];
		if (k === "revision" && sql.includes("perubahan_biaya_disposisi")) scale = 2;
		if (k === "total" && !sql.includes("COUNT(")) scale = 2;
		if (k === "reserved" && sql.includes("kas_bank")) scale = 2;
		if (
			k === "gross" &&
			/penggajian|alokasi_biaya_tk|batch_biaya_tenaga_kerja/.test(sql) &&
			!sql.includes("penimbangan_tbs")
		)
			scale = 2;
		if (k === "held" && sql.includes("pengembalian_dana")) scale = 2;
		if (k === "billed" && sql.includes("bukti_penerimaan_barang")) scale = 3;
		if (k === "remaining" && sql.includes("dana_pelanggan")) scale = 2;
		if (scale != null) row[k] = v.toFixed(scale);
		else if (!Number.isInteger(v)) row[k] = Number(v.toFixed(6)).toString();
	}
	return row;
}
const ids = Object.entries(metadata)
	.filter(([, m]) => m.auto)
	.map(([t]) => "(SELECT COALESCE(max(id),0) FROM " + t + ') AS "' + t + '"')
	.join(",");
export function poolFor(database) {
	return {
		database,
		async getConnection() {
			return new Connection(database);
		},
	};
}

// D1 commits the guarded batch atomically. Revision checking also covers concurrent
// tabs where both workers initially read the same stock balance or document.
class Connection {
	constructor(db) {
		this.db = db;
		this.queue = [];
		this.serial = Promise.resolve();
	}
	async beginTransaction() {}
	release() {}
	async rollback() {
		this.queue = [];
	}
	async commit() {
		if (!this.queue.length) return;
		try {
			await this.db.batch([
				statement(
					this.db,
					"UPDATE status_demo SET revision=CASE WHEN revision=? THEN revision+1 ELSE -1 END WHERE id=1",
					[this.rev],
				),
				...this.queue.map((s) => statement(this.db, s.sql, s.args)),
			]);
		} catch (e) {
			if (/revision_guard/.test(e.message))
				throw Object.assign(new Error("concurrent revision"), { errno: 1213 });
			if (/UNIQUE constraint failed/i.test(e.message))
				throw Object.assign(e, { errno: 1062 });
			throw e;
		}
	}
	query(input, params = []) {
		if (input.startsWith("SET TRANSACTION")) return Promise.resolve();
		const job = this.serial.then(() => this.execute(input, params));
		this.serial = job.catch(() => {});
		return job;
	}
	async execute(input, params) {
		if (input === "SAVEPOINT preview_cost") {
			this.mark = {
				at: this.queue.length,
				ids: this.ids ? { ...this.ids } : undefined,
			};
			return;
		}
		if (input === "ROLLBACK TO SAVEPOINT preview_cost") {
			this.queue.length = this.mark.at;
			this.ids = this.mark.ids;
			this.mark = null;
			return;
		}
		let n = 0;
		let sql = sqlite(input).replace(/\?/g, () => {
			const a = params[n++];
			return Array.isArray(a) ? a.map(() => "?").join(",") || "NULL" : "?";
		});
		const args = params.flat();
		const target = sql.match(
			/^(INSERT INTO|INSERT OR IGNORE INTO|DELETE FROM|UPDATE)\s+(\w+)/i,
		);
		if (!target) {
			if (!/^(SELECT|WITH)\b/i.test(sql)) throw Error("Unexpected statement");
			if (this.rev === undefined) {
				const [r, result] = await this.db.batch([
					this.db.prepare("SELECT revision FROM status_demo WHERE id=1"),
					statement(this.db, sql, args),
				]);
				this.rev = r.results[0]?.revision;
				return result.results.map((r) => normalize(r, sql));
			}
			const r = await this.preview({ sql, args });
			return r.results.map((r) => normalize(r, sql));
		}
		const table = target[2],
			def = metadata[table];
		if (!def || this.rev == null)
			throw Error("Transaction must begin with an authenticated read");
		let insertId = 0;
		if (target[1] === "INSERT INTO" && def.auto) {
			if (!this.ids) this.ids = await this.db.prepare("SELECT " + ids).first();
			insertId = ++this.ids[table];
			const before = sql;
			sql = sql
				.replace(
					/^(INSERT INTO \w+\s*\()([^)]+)\)\s*VALUES\s*\(/i,
					"$1id,$2) VALUES(?,",
				)
				.replace(
					/^(INSERT INTO \w+\s*\()([^)]+)\)\s*SELECT /i,
					"$1id,$2) SELECT ?,",
				);
			if (sql === before) throw Error("Unrecognized insert " + table);
			args.unshift(insertId);
		}
		const item = { table, sql, args };
		// Commands with conditional updates check affected rows before continuing.
		let affectedRows = 1;
		if (
			(target[1] === "UPDATE" && / WHERE [\s\S]+ AND /i.test(sql)) ||
			(table === "utang_piutang" && target[1] === "INSERT INTO")
		) {
			affectedRows = (await this.preview(item)).meta.changes;
		}
		this.queue.push(item);
		return { insertId, affectedRows };
	}
	async preview(item) {
		// Evaluate read-after-write dependencies on transaction-local copies. The
		// copies are populated and cleared in one indivisible D1 batch, even on error.
		const changed = new Set(this.queue.map((x) => x.table));
		const touched = new Set();
		const deps = (sql) => {
			for (const name of sql.match(/\b\w+\b/g) || [])
				if (changed.has(name)) touched.add(name);
		};
		if (item.table) touched.add(item.table);
		deps(item.sql);
		if (!touched.size) return statement(this.db, item.sql, item.args).all();
		let count;
		do {
			count = touched.size;
			for (const step of this.queue)
				if (touched.has(step.table)) deps(step.sql);
		} while (count !== touched.size);
		const stage = (s) =>
			statement(
				this.db,
				s.sql.replace(/\b\w+\b/g, (word) =>
					touched.has(word) ? "sementara_" + word : word,
				),
				s.args,
			);
		const batch = [
			...[...touched].map((t) =>
				this.db.prepare(
					"INSERT INTO sementara_" +
						t +
						" (" +
						columns(t) +
						") SELECT " +
						columns(t) +
						" FROM " +
						t,
				),
			),
			...this.queue.filter((x) => touched.has(x.table)).map(stage),
			stage(item),
		];
		const at = batch.length - 1;
		for (const t of touched)
			batch.push(this.db.prepare("DELETE FROM sementara_" + t));
		return (await this.db.batch(batch))[at];
	}
}

