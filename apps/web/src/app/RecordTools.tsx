import { useRef, useState, useEffect, type ReactNode } from "react";
import "./record-tools.css";

export function Breakdown({
	items,
	value,
	select,
	label = "Status",
}: {
	items: string[];
	value: string;
	select: (v: string) => void;
	label?: string;
}) {
	const counts = new Map<string, number>();
	for (const v of items) counts.set(v, (counts.get(v) ?? 0) + 1);
	const list = Array.from(counts).sort((a, b) => b[1] - a[1]);
	if (!items.length || (list.length > 10 && !value)) return null;
	const colors = [
		"#28624f",
		"#5974b0",
		"#bf701b",
		"#89549d",
		"#486b81",
		"#836d45",
	];
	return (
		<div className="record-mix" role="group" aria-label={"Filter " + label}>
			<div aria-hidden="true">
				{list.map(([name, n], i) => (
					<i key={name} style={{ flex: n, background: colors[i % 6] }} />
				))}
			</div>
			<button type="button" aria-pressed={!value} onClick={() => select("")}>
				Semua <b>{items.length}</b>
			</button>
			{list.map(([name, n], i) => (
				<button
					type="button"
					key={name}
					aria-pressed={name === value}
					onClick={() => select(name === value ? "" : name)}
				>
					<i style={{ background: colors[i % 6] }} />
					{name} <b>{n}</b>
				</button>
			))}
		</div>
	);
}
export function RecordPanel({
	title,
	close,
	rows,
	children,
}: {
	title: string;
	close: () => void;
	rows: [string, string][];
	children?: ReactNode;
}) {
	const ref = useRef<HTMLDialogElement>(null);
	useEffect(() => {
		const d = ref.current!;
		const before = document.activeElement;
		d.showModal();
		return () => {
			d.close();
			if (before instanceof HTMLElement) before.focus({ preventScroll: true });
		};
	}, []);
	return (
		<dialog
			ref={ref}
			aria-label={title}
			className="andira-panel"
			onCancel={close}
			onClick={(e) => {
				if (e.target === e.currentTarget) {
					const r = e.currentTarget.getBoundingClientRect();
					if (
						e.clientX < r.left ||
						e.clientY < r.top ||
						e.clientX > r.right ||
						e.clientY > r.bottom
					)
						close();
				}
			}}
		>
			<div className="panel-head">
				<h2>{title}</h2>
				<button type="button" onClick={close}>
					Tutup
				</button>
			</div>
			<dl>
				{rows.map(([label, v], i) => (
					<div key={i}>
						<dt>{label}</dt>
						<dd>{v || "—"}</dd>
					</div>
				))}
			</dl>
			{children}
		</dialog>
	);
}
export function ReviewFields() {
	const [rows, setRows] = useState<[string, string][] | null>(null);
	return (
		<>
			<button
				type="button"
				className="review-values"
				onClick={(e) => {
					const form = e.currentTarget.form;
					if (!form || !form.reportValidity()) return;
					const values: [string, string][] = [];
					for (const field of Array.from(form.elements)) {
						if (
							!(
								field instanceof HTMLInputElement ||
								field instanceof HTMLSelectElement ||
								field instanceof HTMLTextAreaElement
							) ||
							!field.name ||
							field.disabled ||
							["hidden", "password", "file"].includes(field.type) ||
							(["radio", "checkbox"].includes(field.type) &&
								!(field as HTMLInputElement).checked)
						)
							continue;
						const label =
							field.labels?.[0]?.childNodes[0]?.textContent?.trim() ||
							field.dataset.label ||field.getAttribute("aria-label") ||
							field.name;
						const value =
							field instanceof HTMLSelectElement
								? field.value
									? field.selectedOptions[0]?.text
									: ""
								: field.value;
						const group = field
							.closest("fieldset")
							?.querySelector("legend")?.textContent;
						let formatted = field.dataset.display || value || "—";
						if (field.type === "date" && value)
							formatted = value.split("-").reverse().join("/");
						if (
							field.type === "number" &&
							value &&
							/\bRp\b/i.test(label) &&
							Number.isSafeInteger(Number(value) * 100)
						)
							formatted =
								"Rp" +
								Number(value).toLocaleString("id-ID", {
									maximumFractionDigits: 2,
								});
						values.push([group ? group + " · " + label : label, formatted]);
					}
					setRows(values);
				}}
			>
				Periksa isian
			</button>
			{rows && (
				<RecordPanel
					title="Periksa isian"
					rows={rows}
					close={() => setRows(null)}
				>
					<p>
						Belum disimpan. Tutup untuk mengubah isian atau melanjutkan dengan
						tombol di formulir.
					</p>
				</RecordPanel>
			)}
		</>
	);
}
export function Ratio({
	row,
	field,
	columns,
}: {
	row: Record<string, unknown>;
	field: string;
	columns: string[];
}) {
	const base: Record<string, [string, string]> = {
		exposure: ["credit_limit", "Kredit terpakai dari limit"],
		available: ["ceiling", "Sisa dari plafon anggaran"],
		remaining: ["qty", "Sisa karantina dari hasil"],
		take_home: ["gross", "Gaji bersih dari bruto"],
		corrected_net: [
			"corrected_gross",
			"Gaji bersih terkini dari bruto terkini",
		],
	};
	if (!Object.hasOwn(base, field) || row[field] == null) return null;
	const [key, label] = base[field];
	if (
		!columns.includes(key) ||
		(field === "remaining" && !columns.includes("quarantine_lot"))
	)
		return null;
	const total = Number(row[key]),
		v = Number(row[field]);
	if (!(total > 0) || !Number.isFinite(v) || v < 0) return null;
	const ratio = (100 * v) / total;
	return (
		<span
			className="metric-scale"
			title={label}
			aria-label={label}
			role="group"
		>
			<span aria-hidden="true">
				<i style={{ width: Math.min(ratio, 100) + "%" }} />
			</span>
			{ratio.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%
		</span>
	);
}
