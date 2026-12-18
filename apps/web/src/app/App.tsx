import { Loading } from "./Loading";
import { useEffect, useState } from "react";

import { PortalBrand, Icon } from "./PortalShell";
const cycleInfo: Record<string, [string, string]> = {
	purchase: ["purchase", "Pengadaan, penerimaan barang, dan utang pemasok."],
	production: [
		"production",
		"Penerimaan TBS, pengolahan, dan rilis hasil produksi.",
	],
	sales: [
		"sales",
		"Penjualan CPO dan PK, pengiriman, dan pembayaran pelanggan.",
	],
	hr: ["hr", "Administrasi karyawan, waktu kerja, dan penggajian."],
};
type Cycle = { code: string; label: string };
type Load =
	| { status: "loading" | "failed" }
	| { status: "ready"; cycles: Cycle[] };

export function App() {
	const [view, setView] = useState<Load>({ status: "loading" });
	const [attempt, retry] = useState(0);
	useEffect(() => {
		const abort = new AbortController();
		async function load() {
			setView({ status: "loading" });
			try {
				const res = await fetch("/api/v1/demo/cycles", {
					signal: abort.signal,
					cache: attempt ? "reload" : "default",
				});
				if (!res.ok) throw new Error();
				const { data } = await res.json();
				setView({ status: "ready", cycles: data });
			} catch {
				if (!abort.signal.aborted) setView({ status: "failed" });
			}
		}
		void load();
		return () => abort.abort();
	}, [attempt]);
	return (
		<div className="public-page">
			<a className="skip" href="#content">
				Lewati ke konten
			</a>
			<header className="public-header">
				<PortalBrand />
			</header>
			<main id="content">
				<div className="public-hero">
					<div>
						<p>PT Andira Agro Tbk</p>
						<h1>Siklus operasional</h1>
						<a className="enter-link" href="/workspace">
							Ruang kerja <Icon name="arrow" />
						</a>
					</div>
				</div>
				<div className="cycle-directory" aria-live="polite">
					{view.status === "loading" && (
						<Loading label="Mengambil data siklus" compact />
					)}
					{view.status === "failed" && (
						<section>
							<h2>Data belum dapat dimuat</h2>
							<p>Periksa koneksi Anda, lalu coba muat ulang daftar siklus.</p>
							<button type="button" onClick={() => retry((n) => n + 1)}>
								Coba lagi
							</button>
						</section>
					)}
					{view.status === "ready" &&
						(view.cycles.length ? (
							<ul>
								{view.cycles.map((c) => (
									<li key={c.code}>
										<span className="cycle-icon">
											<Icon name={cycleInfo[c.code]?.[0] ?? "documents"} />
										</span>
										<div>
											<strong>{c.label}</strong>
											{cycleInfo[c.code] && <p>{cycleInfo[c.code][1]}</p>}
										</div>
									</li>
								))}
							</ul>
						) : (
							<p>Data demo belum diisi.</p>
						))}
				</div>
			</main>
		</div>
	);
}
