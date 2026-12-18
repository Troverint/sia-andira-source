import { createContext, useContext, useState } from "react";

export const ListScope = createContext("");
const prefix = "andira.list.v1:";

export function clearListState() {
	try {
		for (const key of Object.keys(sessionStorage)) {
			if (key.startsWith(prefix)) sessionStorage.removeItem(key);
		}
	} catch {
		// Browser storage can be disabled.
	}
}

export function useListValue<T extends string | number>(
	name: string,
	initial: T,
): [T, (next: T) => void] {
	const key = prefix + JSON.stringify([useContext(ListScope), name]);
	function read() {
		try {
			const stored = JSON.parse(sessionStorage.getItem(key) ?? "null");
			if (
				typeof stored === typeof initial &&
				(typeof initial !== "number" ||
					(Number.isSafeInteger(stored) && stored >= initial))
			)
				return { key, value: stored as T };
		} catch {
			// A malformed or unavailable entry falls back to the initial value.
		}
		return { key, value: initial };
	}
	const [entry, setEntry] = useState(read);
	if (entry.key !== key) setEntry(read());
	return [
		entry.value,
		(value) => {
			setEntry({ key, value });
			try {
				sessionStorage.setItem(key, JSON.stringify(value));
			} catch {
				// The table still works in memory.
			}
		},
	];
}
