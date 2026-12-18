import { KG_PER_MINUTE } from "../../../../../shared/trade.ts";
import { parseUnits, percentage, fixed } from "../../app/fixed.ts";

type Line = { item: unknown; location: unknown; quantity: string };
type Timing = { shift_minutes?: unknown; downtime?: unknown };

export function batchMetrics(batch: Timing | undefined, lines: Line[], cpo: string, pk: string) {
	const minutes = Number(batch?.shift_minutes) - Number(batch?.downtime);
	const limit =
		Number.isInteger(minutes) && minutes > 0 ? BigInt(minutes) * KG_PER_MINUTE * 1000n : 0n;
	let raw = 0n,
		rework = 0n,
		ready = lines.length > 0;
	for (const line of lines) {
		const amount = parseUnits(line.quantity, 3);
		if (!line.item || amount === null || amount <= 0n) {
			ready = false;
			continue;
		}
		if (line.location === "ULANG") rework += amount;
		else if (line.item === "TBS") raw += amount;
	}
	const input = raw + rework;
	const oil = parseUnits(cpo, 3),
		kernel = parseUnits(pk, 3);
	const output = oil !== null && kernel !== null ? oil + kernel : null;
	const kilograms = (n: bigint) =>
		fixed(n, 3)
			.replace(/\.?0+$/, "")
			.replace(".", ",") + " kg";
	let warning = "";
	if (limit && input > limit)
		warning =
			"Kapasitas terlampaui " +
			kilograms(input - limit) +
			". Kurangi bahan atau bagi ke batch lain. Batas untuk " +
			minutes +
			" menit efektif adalah " +
			kilograms(limit) +
			".";
	else if (ready && !input)
		warning =
			"Pilih minimal satu lot TBS atau bahan olah ulang. Bahan penolong tidak dihitung dalam neraca massa.";
	else if (ready && output !== null && output > input)
		warning =
			"Hasil CPO dan PK melebihi berat bahan sebesar " +
			kilograms(output - input) +
			". Periksa kembali pemakaian TBS, bahan olah ulang dan hasil timbang.";
	else if (ready && output === 0n) warning = "Jumlah hasil CPO dan PK harus lebih dari nol.";
	return {
		warning,
		capacity: kilograms(limit),
		input: kilograms(input),
		minutes,
		utilization: percentage(input, limit),
		oer: oil === null ? "—" : percentage(oil, raw),
		ker: kernel === null ? "—" : percentage(kernel, raw),
		loss: output === null ? "—" : percentage(input - output, input),
		rework: rework > 0n,
	};
}
