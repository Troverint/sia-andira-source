import { portion, slice } from "../purchase/common.ts";
export type CostStep = {
	id: number;
	item: number;
	kind: "receipt" | "fixedIssue" | "issue" | "return" | "rework";
	qty: bigint;
	amount?: bigint;
	source?: number;
};
// Replay immutable posting order. Monetary units are cents and quantity units are grams.
export function replay(steps: CostStep[]) {
	const pools = new Map<number, { qty: bigint; value: bigint }>(),
		costs = new Map<number, bigint>();
	const issued = new Map<
		number,
		{ item: number; qty: bigint; value: bigint; used: bigint }
	>();
	let previous = 0;
	for (const step of steps) {
		const { id, item, kind, qty } = step;
		if (id <= previous || qty <= 0n)
			throw Error("Urutan atau kuantitas biaya tidak valid.");
		previous = id;
		const pool = pools.get(item) ?? { qty: 0n, value: 0n };
		let value: bigint;
		if (kind === "issue" || kind === "fixedIssue") {
			if (pool.qty < qty) throw Error("Saldo pool kurang.");
			value =
				kind === "fixedIssue"
					? (step.amount ?? -1n)
					: portion(pool.value, qty, pool.qty);
			if (value < 0n || value > pool.value)
				throw Error("Nilai keluar melampaui saldo pool.");
			issued.set(id, { item, qty, value, used: 0n });
		} else if (kind === "receipt") {
			if (step.amount === undefined || step.amount < 0n)
				throw Error("Nilai masuk tidak valid.");
			value = step.amount;
		} else {
			const source = issued.get(step.source ?? 0);
			if (!source || (kind === "return" && source.item !== item))
				throw Error("Sumber biaya tidak sesuai.");
			const consumed = kind === "return" ? qty : source.qty;
			if (source.used + consumed > source.qty)
				throw Error("Biaya sumber sudah dipakai.");
			value = slice(source.value, source.used, consumed, source.qty);
			source.used += consumed;
		}
		const sign = kind === "issue" || kind === "fixedIssue" ? -1n : 1n;
		pools.set(item, {
			qty: pool.qty + sign * qty,
			value: pool.value + sign * value,
		});
		costs.set(id, value);
	}
	return { pools, costs };
}
