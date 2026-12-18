import { useState,useRef,useEffect } from "react";
import { useReference } from "./References";
import type { ComponentPropsWithoutRef } from "react";
import "./choice.css";

const emptyHelp: Record<string, string> = {
	parentId:
		"HRD → Kebutuhan tenaga kerja. Minta Manajemen meninjau lowongan. Untuk pelatihan, HSE → Jadwal pelatihan. Pilih jadwal aktif.",
	itemId:
		"Admin → Master data. Aktifkan barang satuan PCS lalu daftarkan di Penyerahan APD. HSE memilih barang yang terdaftar.",
	lineId:
		"Finance → Voucher dan rekonsiliasi. Cari voucher yang belum lunas. Manajemen → Voucher pembayaran. Periksa persetujuan dan status tiap baris.",
	controlId:
		"Gudang → Pengiriman. Periksa surat jalan dan bukti perpindahan kendali sesuai kontrak. Finance → Invoice dan kas. Periksa sisa yang belum ditagih.",
	returnId:
		"Gudang → Pengiriman → Terima retur fisik. QC kemudian memeriksa mutu retur tersebut.",

	employeeId:
		"HRGA → Karyawan dan presensi. Periksa karyawan dan penempatan untuk unit ini.",
	substitute: "Minta HRGA memeriksa karyawan pengganti di unit yang sama.",
	centerId:
		"Minta Admin mengaktifkan pusat biaya di Master data untuk unit ini.",
	locationId:
		"Admin → Master data. Periksa lokasi aktif. Lokasi khusus karantina dan transit tidak dipakai untuk rilis biasa.",
	cutoffId:
		"HRD → Karyawan dan presensi. Cek Cut-off presensi. Bulan yang sudah ditutup tidak muncul. Untuk bulan baru, HRGA perlu mencatat presensi.",
	batchId:
		"Belum ada referensi batch pada bulan payroll ini. Minta QC memverifikasi referensinya jika biaya dibebankan ke batch.",
	allocation:
		"HRD → Payroll dan riwayat. Buka slip yang sudah diposting Finance dan cek alokasi asal.",
	bankId: "Minta Admin menambahkan rekening perusahaan di Kas dan bank.",
	destinationId:
		"Treasury → Kas dan bank. Verifikasi rekening penerima sesuai jenis kewajiban. Finance lalu memuat ulang voucher.",
	voucherId:
		"Belum ada voucher dari petugas lain yang menunggu persetujuan. Finance → Voucher dan rekonsiliasi. Periksa pengajuan.",
	attemptId:
		"Tidak ada transfer yang menunggu hasil atau berstatus belum pasti. Treasury → Rekonsiliasi bank. Periksa bukti dan riwayat sebelum mencoba lagi.",
	transactionId:
		"Tidak ada dana keluar dengan sisa clearing. Treasury → Kas dan bank. Periksa mutasi dan alokasi sebelumnya.",
	vendorId: "Minta Admin memeriksa pemasok aktif di Master data, jenis Mitra.",
	inspectionId:
		"QC → Timbang TBS. Pastikan tiket kebun diterima. Gudang memeriksa apakah tiket sudah dipakai di Terima TBS internal. TBS pembelian masuk melalui Penerimaan barang.",
	outputId:
		"Tidak ada sisa karantina. QC → Hasil dan karantina. Cek sisa dan keputusan terakhir. Produksi → Pengolahan batch. Cek hasil yang sudah dicatat.",
	orderId:
		"Sales → Pesanan pelanggan. Buat pesanan untuk unit ini. Manajemen memeriksa persetujuannya.",
	contractId: "Sales perlu mencatat versi kontrak pelanggan di Pesanan.",
	customerId: "Minta Manajemen mendaftarkan pelanggan di Pesanan pelanggan.",
	lotId:
		"Tidak ada lot dengan stok bebas. QC → Hasil dan karantina. Cek mutu dan rilis. Gudang → Pengiriman. Cek cadangan pesanan lain.",
	reservationId:
		"Belum ada cadangan tersisa. Gudang → Pengiriman → Cadangkan stok. Pilih pesanan disetujui dan cek sisa pengiriman.",
	shipmentId:
		"Gudang → Pengiriman. Cocokkan surat jalan dengan pesanan dan cadangan.",
	fundId:
		"Treasury → Invoice dan kas. Cocokkan penerimaan dengan bukti bank. Periksa saldo dana pelanggan.",
	invoiceId:
		"Finance → Invoice dan kas. Cek invoice pelanggan yang membayar dan sisa piutang.",
	invoiceLineId:
		"Finance → Invoice dan kas. Buka rincian invoice pelanggan yang diterbitkan.",
	noteId:
		"Belum ada nota kredit. Finance → Invoice dan kas. Ajukan nota kredit untuk baris invoice yang dikoreksi.",
	refundId:
		"Belum ada permintaan refund. Finance → Invoice dan kas. Ajukan permintaan ke Manajemen. Treasury hanya membayar setelah persetujuan.",
	allocationId:
		"Finance → Invoice dan kas. Cek alokasi pembayaran sebelum Manajemen melakukan pembalikan.",
};
function explanation(name: string) {
	if (/^stock\d+$/.test(name))
		return "Tidak ada saldo bahan yang bisa dipakai. Gudang → Stok → Saldo per lot. Untuk kebun, QC mencatat Timbang TBS lalu Gudang memilih Terima TBS internal. Untuk pemasok, Gudang memposting Penerimaan barang. Produksi lalu memuat ulang Pengolahan batch.";
	if (/^itemId-\d+$/.test(name))
		return "Tidak ada kewajiban bersaldo pada tampilan ini. Akuntansi → Utang pemasok atau Finance → Payroll dan riwayat. Cek posting dan pembayaran sebelumnya.";
	return (
		emptyHelp[name.replace(/-\d+$/, "")] ??
		"Tetap di akun dan menu ini. Cek unit, pilihan sebelumnya dan status dokumen sumber. Muat ulang setelah data tersedia."
	);
}

type Props = Omit<
	ComponentPropsWithoutRef<"select">,
	"children" | "name" | "id"
> & {
	id: string;
	name: string;
	options: [string, string][];
	emptyHelp?: string;
	waiting?: boolean;
	placeholder?: string;
};

export function Choice({
	id,
	name,
	options,
	emptyHelp,
	waiting,
	placeholder,
	...props
}: Props) {
	const display = useReference();
	const [query, setQuery] = useState("");
	const [selected, setSelected] = useState(String(props.defaultValue ?? ""));
	const current = String(props.value ?? selected);
	const needle = query.toLocaleLowerCase().trim();
	const result = options.filter(
		([v, l]) =>
			!needle || (display(l) + " " + l).toLocaleLowerCase().includes(needle),
	);
	const visible =
		options.length >= 10 && needle
			? options.filter(
					([v, l]) =>
						v === current ||
						(display(l) + " " + l).toLocaleLowerCase().includes(needle),
				)
			: options;
	const empty = options.length === 0;
	const caseNo = /^stock|inspectionId/.test(name)
		? 3
		: /outputId/.test(name)
			? 5
			: /lotId|orderId|controlId|reservationId|shipmentId/.test(name)
				? 6
				: /invoice|fundId|allocationId/.test(name)
					? 26
					: /employeeId|substitute|cutoffId/.test(name)
						? 9
						: /attemptId|transactionId|voucherId|destinationId|lineId$/.test(
									name,
								)
							? 18
							: /bankId|batchId/.test(name)
								? 12
								: /refundId/.test(name)
									? 28
									: /noteId|returnId/.test(name)
										? 27
										: /vendorId|budgetId|parentId|lineId\./.test(name)
											? 1
											: 36;
	const helpId = id + "-why";
	const label=display(options.find(([key])=>key===current)?.[1]??"");
 const select=useRef<HTMLSelectElement>(null);
 const [truncated,showFull]=useState(false);
 useEffect(()=>{
 const el=select.current;
 if(!el||!label){showFull(false);return}
 let active=true;
 const measure=()=>{
 if(!active||!el.clientWidth)return;
 const style=getComputedStyle(el);
 const probe=document.createElement("canvas").getContext("2d");
 if(!probe)return;
 probe.font=style.font||style.fontWeight+" "+style.fontSize+" "+style.fontFamily;
 const space=el.clientWidth-Number.parseFloat(style.paddingLeft)-Math.max(26,Number.parseFloat(style.paddingRight));
 showFull(probe.measureText(label).width>space);
 };
 measure();
 const watcher=new ResizeObserver(measure);
 watcher.observe(el);
 document.fonts.ready.then(measure);
 return ()=>{active=false;watcher.disconnect()};
 },[label]);
 const description = [props["aria-describedby"], empty ? helpId : ""]
		.filter(Boolean)
		.join(" ");
	return (
		<>
			{options.length >= 10 && (
				<div className="choice-search">
					<input
						type="search"
						autoComplete="off"
						placeholder="Cari dalam pilihan…"
						aria-label={
							"Cari dalam daftar " + (props["aria-label"] ?? "pilihan")
						}
						aria-controls={id}
						value={query}
						onKeyDown={(e) => {
							if (e.key === "Enter") e.preventDefault();
						}}
						onChange={(e) => setQuery(e.target.value)}
					/>
					{needle && (
						<small role="status">
							{result.length} cocok
							{current && !result.some(([v]) => v === current)
								? " · Pilihan lama tetap aktif. Pilih pengganti untuk mengubah."
								: ""}
						</small>
					)}
				</div>
			)}
			<select ref={select}
				{...props}
				onChange={(e) => {
					setSelected(e.currentTarget.value);
					setQuery("");
					props.onChange?.(e);
				}}
				id={id}
				name={name}
				aria-describedby={description || undefined}
				aria-invalid={empty ? undefined : props["aria-invalid"]}
				disabled={empty || props.disabled}
				data-empty={empty || undefined}
			>
				<option value="">
					{empty
						? waiting
							? "Pilih sumber dahulu"
							: "Belum ada pilihan"
						: (placeholder ?? (props.required ? "Pilih…" : "Opsional"))}
				</option>
				{visible.map(([value, label]) => (
					<option key={value} value={value}>
						{display(label)}
					</option>
				))}
			</select>
 {truncated&&label&&<small aria-hidden="true" className="choice-full">{label}</small>}
			{empty && (
				<small id={helpId} className="choice-help">
					{emptyHelp ?? explanation(name)}{" "}
					{!waiting && (
						<a
							href={
								"https://troverint.github.io/sia-andira/studi-kasus/#k" +
								(emptyHelp?.includes("lowongan")
									? 8
									: emptyHelp?.includes("pelatihan")
										? 10
										: emptyHelp?.includes("batch")
											? 4
											: caseNo)
							}
							target="_blank"
							rel="noopener noreferrer"
						>
							Lihat contoh ↗
						</a>
					)}
				</small>
			)}
		</>
	);
}
