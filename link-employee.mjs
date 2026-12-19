// Offline tool for the owner of the local simulation. No HTTP endpoint can
// assign an employee identity or undo a link. The default is a read-only preview.
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

function link() {
	const [unit, number, account, flag, ...extra] = process.argv.slice(2);
	if (!unit || !number || !account || (flag && flag !== "--apply") || extra.length)
		throw Error("Cara pakai: node link-employee.mjs UNIT NOMOR_KARYAWAN AKUN [--apply]");
	const file = resolve(process.env.DATA_DIR || "data", "andira.sqlite");
	if (!existsSync(file))
		throw Error("Database lokal belum ada. Jalankan npm start dan buka aplikasi dahulu.");
	const db = new DatabaseSync(file, { readOnly: !flag });
	try {
		db.exec(flag ? "BEGIN IMMEDIATE" : "BEGIN");
		if (!db.prepare("SELECT 1 FROM pragma_table_info('karyawan') WHERE name='user_id'").get())
			throw Error("Buka aplikasi versi terbaru agar migrasi 0005 terpasang.");
		const emp = db
			.prepare("SELECT id,name,user_id FROM karyawan WHERE unit_code=? AND number=?")
			.get(unit, number);
		if (!emp) throw Error("Nomor karyawan tidak ditemukan di unit ini.");
		const user = db
			.prepare(
				"SELECT id,email FROM pengguna u WHERE email=? AND active=1 AND EXISTS (SELECT 1 FROM peran_pengguna r WHERE r.user_id=u.id AND r.unit_code=?)",
			)
			.get(account.includes("@") ? account : account + "@andira.test", unit);
		if (!user) throw Error("Akun tidak aktif atau tidak ditugaskan di unit ini.");
		console.log(unit, number, emp.name, "→", user.email);
		if (emp.user_id === user.id) {
			console.log("Sudah terhubung. Tidak ada perubahan.");
			return;
		}
		if (emp.user_id != null || db.prepare("SELECT 1 FROM karyawan WHERE user_id=?").get(user.id))
			throw Error("Karyawan atau akun sudah terhubung dengan identitas lain.");
		if (!flag) {
			console.log(
				"Pratinjau saja. Pastikan identitas cocok dan ada petugas pengganti untuk payroll. Tambahkan --apply untuk menyimpan.",
			);
			return;
		}
		const change = db
			.prepare("UPDATE karyawan SET user_id=? WHERE id=? AND user_id IS NULL")
			.run(user.id, emp.id);
		if (
			change.changes !== 1 ||
			db.prepare("UPDATE status_demo SET revision=revision+1 WHERE id=1").run().changes !== 1
		)
			throw Error("Database belum siap. Perubahan dibatalkan.");
		db.exec("COMMIT");
		console.log("Tersimpan. Akun ini tidak dapat memproses slipnya sendiri.");
	} finally {
		if (db.isTransaction) db.exec("ROLLBACK");
		db.close();
	}
}
try {
	link();
} catch (error) {
	console.error(error.message);
	process.exitCode = 1;
}
