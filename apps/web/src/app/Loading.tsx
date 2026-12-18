export function Loading({
	label = "Memuat data unit",
	dashboard = false,
	compact = false,
}: {
	label?: string;
	dashboard?: boolean;
	compact?: boolean;
}) {
	return (
		<div
			className="skeleton"
			aria-live="polite"
			aria-atomic="true"
			data-layout={dashboard ? "dashboard" : compact ? "compact" : "rows"}
		>
			<span className="sr-only">{label}…</span>
			{dashboard && (
				<div aria-hidden="true" className="skeleton-metrics">
					<i />
					<i />
					<i />
					<i />
				</div>
			)}
			<div aria-hidden="true">
				<i />
				<i />
				{!compact && (
					<>
						<i />
						<i />
						<i />
					</>
				)}
			</div>
			{dashboard && (
				<div aria-hidden="true">
					<i />
					<i />
					<i />
				</div>
			)}
		</div>
	);
}
