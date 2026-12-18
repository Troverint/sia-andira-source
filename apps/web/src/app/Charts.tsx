import { useState } from "react";
import { percentage } from "./fixed";
import type { ChartData, Segment } from "./dashboard-model";

const colors = ["#167253", "#C07824", "#3973A5", "#8264AA", "#518D87", "#795348"];
const color = (i: number) => colors[i % colors.length];
// Convert only the bounded geometric proportion to floating point.
const ratio = (n: bigint, total: bigint) =>
	total > 0n && n > 0n ? Number((n * 1000000n) / total) / 1000000 : 0;
const maximum = (segments: Segment[]) =>
	segments.reduce((max, s) => (s.size > max ? s.size : max), 0n);

function compact(n: bigint, unit: ChartData["unit"]) {
	const scale = unit === "money" ? 100n : unit === "mass" ? 1000n : 1n;
	const amount = n / scale;
	const [factor, suffix] =
		amount >= 1000000000000n
			? ([1000000000000n, " T"] as const)
			: amount >= 1000000000n
				? ([1000000000n, " M"] as const)
				: amount >= 1000000n
					? ([1000000n, " jt"] as const)
					: amount >= 10000n
						? ([1000n, " rb"] as const)
						: ([1n, ""] as const);
	const base = scale * factor;
	const tenths = (n * 10n + base / 2n) / base;
	const text =
		n > 0n && tenths === 0n
			? "<0,1"
			: (tenths / 10n).toLocaleString("id-ID") + (tenths % 10n ? "," + String(tenths % 10n) : "");
	return (
		(n * 10n !== tenths * base ? "≈" : "") +
		(unit === "money" ? "Rp" : "") +
		text +
		suffix +
		(unit === "mass" ? " kg" : "")
	);
}

export function DonutChart({ label, segments, unit }: ChartData) {
	const [picked, select] = useState<number | null>(null);
	const total = segments.reduce((n, s) => n + s.size, 0n);
	const part = picked === null ? undefined : segments[picked];
	const center = compact(part?.size ?? total, unit);
	if (segments.some((s) => s.size < 0n))
		return <HorizontalBarChart label={label} segments={segments} kind="bar" />;
	let start = 0;
	return (
		<figure className="andira-chart chart-donut">
			<figcaption>{label}</figcaption>
			<svg
				viewBox="0 0 180 180"
				aria-hidden="true"
				width="180"
				height="180"
				onMouseLeave={() => select(null)}
			>
				<circle cx="90" cy="90" r="72" fill="none" stroke="#E6EDE9" strokeWidth="15" />
				{segments.map((s, i) => {
					const size = ratio(s.size, total) * 100,
						offset = start;
					start += size;
					if (!size) return null;
					return (
						<circle
							key={s.label}
							cx="90"
							cy="90"
							r="72"
							transform="rotate(-90 90 90)"
							fill="none"
							stroke={color(i)}
							strokeWidth="15"
							pathLength="100"
							strokeDasharray={size + " " + (100 - size)}
							strokeDashoffset={-offset}
							opacity={part && picked !== i ? 0.34 : 1}
							onMouseEnter={() => select(i)}
						>
							<title>{s.label + " · " + s.value + " · " + percentage(s.size, total)}</title>
						</circle>
					);
				})}
				<text x="90" y="83" textAnchor="middle" fontSize="12" fill="#53665D">
					{part ? percentage(part.size, total) : "Total"}
				</text>
				<text
					x="90"
					y="105"
					textAnchor="middle"
					fontSize={Math.min(20, 155 / center.length)}
					fill="#173A2C"
					fontWeight="700"
				>
					{center}
				</text>
			</svg>
			<ul className="chart-legend">
				{segments.map((s, i) => (
					<li
						key={s.label}
						data-active={picked === i}
						onMouseEnter={() => select(i)}
						onMouseLeave={() => select(null)}
					>
						<span>
							<svg width="10" height="10" aria-hidden="true">
								<rect width="10" height="10" rx="3" fill={color(i)} />
							</svg>
							{s.label}
						</span>
						<strong>
							{s.value} <span>· {percentage(s.size, total)}</span>
						</strong>
					</li>
				))}
			</ul>
		</figure>
	);
}

export function HorizontalBarChart({ label, segments, maximum: max }: ChartData) {
	const peak = max ?? maximum(segments);
	return (
		<figure className="andira-chart chart-horizontal">
			<figcaption>{label}</figcaption>
			{segments.map((s, i) => (
				<div key={s.label} className="chart-line" title={s.label + " · " + s.value}>
					<span>{s.label}</span>
					<strong>{s.value}</strong>
					<svg width="100%" height="8" aria-hidden="true">
						<title>{s.label + " · " + s.value}</title>
						<rect width="100%" height="8" rx="4" fill="#E6EDE9" />
						<rect
							width={Math.min(100, ratio(s.size, peak) * 100) + "%"}
							height="8"
							rx="4"
							fill={max ? colors[0] : color(i)}
						/>
					</svg>
				</div>
			))}
		</figure>
	);
}

export function TrendBarChart({ label, segments, maximum: max }: ChartData) {
	const peak = max ?? maximum(segments);
	return (
		<figure className="andira-chart chart-trend">
			<figcaption>{label}</figcaption>
			<div className="chart-plot" aria-hidden="true">
				{segments.map((s, i) => {
					const h = Math.min(100, ratio(s.size, peak) * 100);
					return (
						<div className="chart-column" key={s.label} title={s.label + " · " + s.value}>
							<svg width="100%" height="100" viewBox="0 0 60 100" preserveAspectRatio="none">
								<title>{s.label + " · " + s.value}</title>
								<rect
									x="10"
									width="40"
									y={100 - h}
									height={h}
									rx="3"
									fill={i === segments.length - 1 ? "#126349" : "#54997D"}
								/>
							</svg>
							<span>{s.tick ?? s.label}</span>
						</div>
					);
				})}
			</div>
			<ul className="chart-legend">
				{segments.map((s) => (
					<li key={s.label}>
						<span>{s.label}</span>
						<strong>{s.value}</strong>
					</li>
				))}
			</ul>
		</figure>
	);
}
export function Chart({ data }: { data: ChartData }) {
	if (!data.segments.length) return null;
	return data.kind === "donut" ? (
		<DonutChart {...data} />
	) : data.kind === "trend" ? (
		<TrendBarChart {...data} />
	) : (
		<HorizontalBarChart {...data} />
	);
}
