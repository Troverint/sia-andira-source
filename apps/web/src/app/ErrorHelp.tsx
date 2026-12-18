import { useEffect, useRef } from "react";
export function ErrorHelp({ message }: { message: string }) {
	const ref = useRef<HTMLSpanElement>(null);
	const [reason, steps] = message.split("\nLangkah berikutnya\n");
	useEffect(() => {
		const el = ref.current;
		if (!el || !steps) return;
		const bounds = el.getBoundingClientRect();
		if (bounds.bottom < 60 || bounds.top > innerHeight)
			el.scrollIntoView({ block: "center" });
	}, [message, steps]);
	if (!message) return null;
	return (
		<span
			ref={ref}
			style={{
				display: "block",
				textAlign: "left",
				overflowWrap: "anywhere",
				whiteSpace: "normal",
				lineHeight: 1.55,
			}}
		>
			<strong>{reason}</strong>
			{steps && (
				<span style={{ display: "block", marginTop: 6, fontWeight: 400 }}>
					<strong>Langkah berikutnya</strong>
					<br />
					{steps}
				</span>
			)}
		</span>
	);
}
