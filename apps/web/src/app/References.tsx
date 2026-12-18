import { createContext, useContext, useState, type ReactNode } from "react";
import names from "./demo-references.json";
import "./references.css";

const references: Record<string, string> = names;
const token =
	/(?<![\p{L}\p{N}_-])(?:(?:DEMO|LAT)-2612-[A-Z0-9-]+|M4-[QD]-\d+)(?![\p{L}\p{N}_-])/gu;

// Only the display changes. A lot number is a separate sequence from a demo exercise.
export function readable(value: string) {
	return value.replace(token, (id) => {
		if (id.startsWith("M4-Q-")) return "Karantina " + id.slice(5);
		if (id.startsWith("M4-D-")) return "Hasil mutu " + id.slice(5);
		return references[id] ?? id;
	});
}

// A full code or its shorthand takes priority over a substring (PO 02 vs CPO 02).
const exactNumbers = new Map<string, string>();
for (const [id, label] of Object.entries(references)) {
	const short = id.split("-2612-")[1] + " " + label.slice(-2);
	for (const key of [id, short, label]) exactNumbers.set(key.toLowerCase(), id);
}

export function matchesNumber(text: string, query: string) {
	const id = exactNumbers.get(query);
	if (id)
		return text.toLowerCase() === query || !!text.match(token)?.includes(id);
	return searchText(text).toLocaleLowerCase("id-ID").includes(query);
}

export function searchText(value: string) {
	const label = readable(value);
	if (label === value) return value;
	const short = value.replace(
		/(DEMO|LAT)-2612-([A-Z0-9-]+)/g,
		(id, series, kind) =>
			references[id] ? kind + (series === "LAT" ? " 02" : " 01") : id,
	);
	return [value, label, short].join(" ");
}

const Mode = createContext<{
	original: boolean;
	change: (show: boolean) => void;
} | null>(null);
const preference = "andira.originalReferences";

export function ReferenceProvider({ children }: { children: ReactNode }) {
	const [original, setOriginal] = useState(() => {
		try {
			return sessionStorage.getItem(preference) === "yes";
		} catch {
			return false;
		}
	});
	function change(value: boolean) {
		setOriginal(value);
		try {
			sessionStorage.setItem(preference, value ? "yes" : "no");
		} catch {
			/* The preference can still be used without storage. */
		}
	}
	return <Mode.Provider value={{ original, change }}>{children}</Mode.Provider>;
}

export function CodeSwitch() {
	const mode = useContext(Mode);
	if (!mode) return null;
	const { original, change } = mode;
	return (
		<label className="original-codes">
			<input
				type="checkbox"
				checked={original}
				onChange={(e) => change(e.currentTarget.checked)}
			/>
			Tampilkan kode asli
		</label>
	);
}

export function useReference() {
	const original = useContext(Mode)?.original;
	return original ? (text: string) => text : readable;
}

export function Reference({ value }: { value: unknown }) {
	const display = useReference();
	const raw = String(value ?? "—");
	const label = display(raw);
	return label === raw ? raw : <span title={raw}>{label}</span>;
}
