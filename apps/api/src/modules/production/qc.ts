import { fail, id, str, type Actor } from "../../core/foundation.ts";
import {
	date,
	qty,
	decimal,
	cents,
	master,
	slice,
	type DB,
	type Input,
} from "../purchase/common.ts";
import { writeJournal } from "../m3/shared.ts";
import {
	action,
	batch,
	code,
	move,
	quarantineLot,
	dispositionLot,
} from "./shared.ts";
export async function inspectOutput(db: DB, a: Actor, b: Input) {
	const output = id(b.outputId),
		day = date(b.date),
		kind = str(b.decision),
		q = qty(b.qty);
	if (!["hold", "release", "downgrade", "scrap", "rework"].includes(kind))
		fail(422, "Disposisi tidak dikenal.");
	const [o] = await db.query(
		"SELECT o.* FROM hasil_produksi o JOIN batch_biaya_tenaga_kerja p ON p.id=o.batch_id WHERE o.id=? AND p.unit_code=? FOR UPDATE",
		[output, a.unit],
	);
	if (!o) fail(404, "Lot hasil tidak ditemukan.");
	const d = await batch(db, a, o.batch_id);
	if (day < d.business_day) fail(422, "Tanggal uji mendahului produksi.");
	str(b.parameter, 100);
	str(b.result, 100);
	str(b.grade, 32);
	str(b.note, 200);
	const total = qty(o.qty, true),
		used = qty(o.processed, true);
	const value = total ? slice(cents(o.amount, true), used, q, total) : 0n;
	return action(
		db,
		a,
		kind,
		b,
		day,
		{ batch: d.id, output, q, value: kind === "hold" ? 0n : value },
		async (x, e) => {
			if (q > total - used) fail(409, "Kuantitas melebihi sisa karantina.");
			if (kind === "hold") return;
			await move(
				db,
				e,
				1,
				o.item_id,
				await code(db, a, "location", "KAR"),
				quarantineLot(output),
				-q,
				0n,
			);
			const sale = kind === "release" || kind === "downgrade";
			if (sale || kind === "rework") {
				const loc = sale
					? await master(db, a, b.locationId, "location")
					: { id: await code(db, a, "location", "ULANG"), code: "ULANG" };
				if (sale && ["KAR", "ULANG", "RET-Q", "TRANSIT"].includes(loc.code))
					fail(422, "Pilih gudang jual.");
				await move(
					db,
					e,
					2,
					o.item_id,
					loc.id,
					dispositionLot(x),
					q,
					sale ? value : 0n,
				);
			}
			if (value && kind !== "rework")
				await writeJournal(
					db,
					a.unit,
					e,
					day,
					new Map([
						[sale ? "1101" : "5301", value],
						["1312", -value],
					]),
				);
			await db.query(
				"UPDATE hasil_produksi SET processed=processed+? WHERE id=?",
				[decimal(q, 3), output],
			);
		},
	);
}
