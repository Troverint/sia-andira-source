import {ErrorHelp} from "../../app/ErrorHelp";
import { Loading } from "../../app/Loading";
import { useListValue } from "../../app/list-state";
import { useState, useEffect } from "react";
import { api, decimal, money, downloadReport, type CellRow } from "../../app/workspace-api";
import { Table } from "../m3/Operations";
const names: Record<string, string> = {
	fieldwork: "Presensi dan panen lapangan",
	performance: "Penilaian kinerja",
	leave: "Cuti",
	safety: "K3 dan APD",
	skills: "Pelatihan dan sertifikasi",
	employment: "Kontrak dan BPJS",
	payroll: "Payroll",
	costs: "Realisasi biaya tenaga kerja",
	attendance: "Presensi",
	purchases: "Pengadaan",
	production: "Produksi",
	sales: "Penjualan",
};
const columnLabels: Record<string, string> = {
	Bruto: "Bruto (Rp)",
	Neto: "Neto (Rp)",
	Nominal: "Nominal (Rp)",
	Panen_kg: "Panen (kg)",
	Lembur_jam: "Lembur (jam)",
	Lembur: "Lembur (jam)",
};
function totalLabel(key: string, value: string | number) {
	const label = key.replaceAll("_", " ");
	const amount = columnLabels[key]?.endsWith("(Rp)")
		? money(String(value).replace(/(\.\d{2})0$/, "$1"))
		: decimal(value);
	return label + " · " + amount;
}
type Report = {
	columns: string[];
	rows: CellRow[];
	more: boolean;
	unit: string;
	generatedAt: string;
	totals: Record<string, string | number>;
};
export function Reports() {
	const [downloading, setDownloading] = useState(false);
	const [downloadError, setDownloadError] = useState("");
	const [list, setList] = useState<string[]>(),
		[savedKind, setKind] = useListValue<string>(
			"kind",
			new URLSearchParams(location.search).get("report") ?? "",
		),
		[from, setFrom] = useListValue<string>("from", ""),
		[to, setTo] = useListValue<string>("to", ""),
		[place, setPlace] = useListValue<string>("place", ""),
		[page, setPage] = useListValue<number>("page", 1),
		[result, setResult] = useState<Report>(),
		[error, setError] = useState("");
	const kind = list?.includes(savedKind) ? savedKind : (list?.[0] ?? "");
	const params = new URLSearchParams({
		...(kind === "purchases" && place ? { location: place } : {}),
		...(from ? { from } : {}),
		...(to ? { to } : {}),
	}).toString();
	useEffect(() => {
		let active = true;
		api<string[]>("reports")
			.then((k) => {
				if (active) {
					setList(k);
				}
			})
			.catch((e) => {
				if (active) setError(e.message);
			});
		return () => {
			active = false;
		};
	}, []);
	useEffect(() => {
		let active = true;
		setResult(undefined);
		setError("");
		if (kind)
			api<Report>(`reports/${kind}?page=${page}&${params}`)
				.then((r) => {
					if (active) setResult(r);
				})
				.catch((e) => {
					if (active) setError(e.message);
				});
		return () => {
			active = false;
		};
	}, [kind, page, params]);
	if (!list) return error ? <p role="alert"><ErrorHelp message={error} /></p> : <Loading label="Memuat jenis laporan" />;
	if (!list.length) return <p role="status">Belum ada laporan untuk peran ini. Periksa Peran dan unit atau lihat daftar hak ekspor di panduan.</p>;
	return (
		<section className="reports-view">
			<div className="fields">
				<label>
					<span id="report-type-label">Laporan</span>
					<select
						aria-labelledby="report-type-label"
						value={kind}
						onChange={(e) => {
							setKind(e.target.value);
							setPage(1);
						}}
					>
						{list?.map((k) => (
							<option key={k} value={k}>
								{names[k]}
							</option>
						))}
					</select>
				</label>
				{kind === "purchases" && (
					<label>
						Kode lokasi{" "}
						<input
							value={place}
							onChange={(e) => {
								setPlace(e.target.value);
								setPage(1);
							}}
						/>
					</label>
				)}
				<label>
					Dari tanggal{" "}
					<input
						type="date"
						value={from}
						onChange={(e) => {
							setFrom(e.target.value);
							setPage(1);
						}}
					/>
				</label>
				<label>
					Sampai tanggal{" "}
					<input
						type="date"
						value={to}
						onChange={(e) => {
							setTo(e.target.value);
							setPage(1);
						}}
					/>
				</label>
			</div>
			{error ? (
				<p role="alert"><ErrorHelp message={error} /></p>
			) : result ? (
				<>
					<button type="button" className="report-download" disabled={downloading}
						onClick={async () => {
							setDownloading(true);
							setDownloadError("");
							try { await downloadReport(kind, params); }
							catch (e) { setDownloadError(e instanceof Error ? e.message : "Gagal mengunduh laporan."); }
							finally { setDownloading(false); }
						}}>
						{downloading ? "Menyiapkan CSV…" : "Unduh CSV sesuai filter"}
					</button>
					{downloadError && <p role="alert"><ErrorHelp message={downloadError} /></p>}
					<p>
						{kind === "fieldwork" &&
							"Total kg dan lembur hanya mencakup catatan yang disetujui. "}
						Unit {result.unit} · Dihitung{" "}
						{new Date(result.generatedAt).toLocaleString("id-ID", {
							timeZone: "Asia/Jakarta",
						})}{" "}
						WIB
					</p>
					<p>
						{Object.entries(result.totals)
							.map(([k, v]) => totalLabel(k, v))
							.join("  /  ")}
					</p>
					{(page > 1 || result.more) && (
						<p>
							Halaman {page}. Pencarian dan pengurutan berlaku di halaman ini.
							Total dan CSV mencakup semua halaman sesuai filter.
						</p>
					)}
					<Table
						serverPage={page}
						links={
							["attendance", "costs"].includes(kind)
								? undefined
								: (r) => {
										const prefix = (
											{
												purchases: "purchase&purchaseId=",
												production: "production&event=",
												sales: "sales&event=",
												payroll: "payroll&runId=",
											} as Record<string, string>
										)[kind];
										return [
											[
												"/workspace?view=" +
													(prefix ??
														"support&kind=" +
															encodeURIComponent(String(r.Jenis)) +
															"&record=") +
													(r.Payroll_asal ?? r.ID) +
													"&from=reports",
												"Buka " + String(r.Referensi ?? r.ID),
											],
										];
									}
						}
						title={names[kind]}
						rows={result.rows}
						columns={result.columns.map((c) => [
							c,
							columnLabels[c] ?? c.replaceAll("_", " "),
						])}
					/>
					{(page > 1 || result.more) && (
						<div className="table-pager">
							<button
								type="button"
								disabled={page === 1}
								onClick={() => setPage(page - 1)}
							>
								Sebelumnya
							</button>{" "}
							<span>Halaman {page}</span>
							<button
								type="button"
								disabled={!result.more}
								onClick={() => setPage(page + 1)}
							>
								Berikutnya
							</button>
						</div>
					)}
				</>
			) : (
				<Loading label="Memuat laporan" />
			)}
		</section>
	);
}
