// Keep the server's explanation. Derive handoffs from the operation, never from user-supplied identifiers.
const purchase: Record<string, string> = {
	requests: "Gudang → Permintaan pembelian",
	rfqs: "Pengadaan → Permintaan penawaran",
	quotes: "Pengadaan → Penawaran pemasok",
	orders: "Pengadaan → Pesanan pembelian",
	inspections: "QC → Pengesahan timbang",
	receipts: "Gudang → Penerimaan barang",
	returns: "Gudang → Retur pemasok",
	invoices: "Akuntansi → Invoice pemasok",
	budgets: "Admin → Anggaran",
};
const mill: Record<string, string> = {
	weigh: "QC → Timbang TBS",
	receive: "Gudang → Modul lainnya → Produksi → Timbang dan terima TBS",
	batches: "Produksi → Pengolahan batch",
	process: "Produksi → Pengolahan batch",
	qc: "QC → Pemeriksaan mutu",
	submit: "Produksi → Tinjauan biaya",
	approve: "Manajemen → Tinjauan biaya",
	return: "Manajemen → Tinjauan biaya",
	preview: "Akuntansi → Tinjauan biaya",
	finalize: "Akuntansi → Tinjauan biaya",
};
const people: Record<string, [string, string, string?]> = {
	contract: ["Kontrak kerja", "HRGA", "HRD"],
	leave: ["Cuti dan izin", "HRGA", "HRD"],
	identity: ["Perubahan identitas", "HRGA", "HRD"],
	bpjs: ["Kepesertaan BPJS", "HRGA"],
	fieldwork: ["Presensi dan panen", "Mandor", "HRD"],
	vacancy: ["Kebutuhan tenaga kerja", "HRD", "Manajemen"],
	candidate: ["Rekrutmen dan pelamar", "HRD"],
	performance: ["Penilaian kinerja", "HRD", "Manajemen"],
	course: ["Jadwal pelatihan", "HSE"],
	enrollment: ["Peserta dan sertifikasi", "HSE", "HRD"],
	medical: ["Kesehatan kerja", "HSE", "HRD"],
	facility: ["Fasilitas K3", "HSE"],
	safety: ["Laporan K3", "HSE", "Manajemen"],
	ppe: ["Penyerahan APD", "HSE", "Gudang"],
};
const same = "Akun saat ini";
function destination(path: string, kind: string) {
	const [area, op = ""] = path.split("/"),
		last = path.split("/").pop();
	switch (area) {
		case "purchase":
			if (/\/(approve|return|reject)$/.test(path))
				return "Manajemen → Dokumen pengadaan";
			if (last === "send") return "Pengadaan → Dokumen pengadaan";
			if (path.endsWith("/post") && op !== "receipts")
				return "Akuntansi → Dokumen pengadaan";
			return purchase[op] || same + " → Dokumen pengadaan";
		case "production":
			return mill[op] || same + " → Riwayat produksi";
		case "sales": {
			const role = [
				"customers",
				"approve",
				"cancel",
				"dispute",
				"credit-approve",
				"reverse",
				"refund-approve",
			].includes(op)
				? "Manajemen"
				: ["reserve", "dispatch", "delivery", "returns"].includes(op)
					? "Gudang"
					: op === "return-qc"
						? "QC"
						: ["receipts", "classify", "refund-pay"].includes(op)
							? "Treasury"
							: [
										"allocate",
										"invoices",
										"credit-notes",
										"refund-requests",
									].includes(op)
								? "Finance"
								: op
									? "Sales"
									: same;
			const menu = [
				"customers",
				"contracts",
				"quotes",
				"orders",
				"approve",
				"cancel",
			].includes(op)
				? "Pesanan pelanggan"
				: [
							"reserve",
							"dispatch",
							"delivery",
							"returns",
							"return-qc",
							"dispute",
						].includes(op)
					? "Pengiriman"
					: op === "reports"
						? "Laporan piutang"
						: op
							? "Invoice dan kas"
							: "Pendapatan";
			return role + " → " + menu;
		}
		case "support": {
			if (op === "catalog") return "Admin → Modul lainnya → Penyerahan APD";
			const key = op === "records" ? kind : op;
			if (!Object.hasOwn(people, key))
				return same + " → Modul SDM yang sedang dibuka";
			const [menu, owner, reviewer] = people[key];
			const review =
				op === "records" &&
				(["approve", "reject", "archive", "issue"].includes(last || "") ||
					(last === "follow" && key !== "safety") ||
					(key === "contract" && last === "end"));
			return (review && reviewer ? reviewer : owner) + " → " + menu;
		}
		case "hr":
			return (
				(op === "cutoffs" ? "HRD" : op ? "HRGA" : same) +
				" → Karyawan dan presensi"
			);
		case "payroll":
			if (op === "rules") return "Admin → Payroll dan riwayat";
			if (op === "batches") return "QC → Modul lainnya → Payroll";
			return (
				(/\/(approve|reject|return)$/.test(path)
					? "Manajemen"
					: /\/(verify|post)$/.test(path)
						? "Finance"
						: op === "runs" && !/\/\d+$/.test(path)
							? "HRD"
							: same) + " → Payroll dan riwayat"
			);
		case "finance":
			if (op === "banks") return "Admin → Kas dan bank";
			if (op === "payment-vouchers" || op === "payment-voucher-lines")
				return path.endsWith("/approve")
					? "Manajemen → Voucher pembayaran"
					: "Finance → Voucher dan rekonsiliasi";
			return op ? "Treasury → Kas dan bank" : same + " → Kas dan bank";
		case "inventory":
			return same + " → Stok";
		case "masters":
			return "Admin → Master data";
		case "documents":
			return (
				(last === "approve"
					? "Manajemen"
					: last === "post"
						? "Akuntansi"
						: same) + " → Dokumen saldo awal"
			);
		case "accounting":
			return same + (op === "periods" ? " → Periode" : " → Buku besar");
		case "reports":
			return same + " → Laporan dan ekspor";
		case "profile":
		case "auth":
			return same + " → Profil dan tugas";
		default:
			return same + " → Menu yang sedang dibuka";
	}
}
export function guidance(
	path: string,
	status: number,
	reason: string,
	kind = "",
	write = false,
) {
	path = path.split("?")[0];
	const go = destination(path, kind);
	const hr = /^(support|hr|payroll)(\/|$)/.test(path);
	const sale = path === "sales" || path.startsWith("sales/");
	const buy = path === "purchase" || path.startsWith("purchase/");
	const local =
		path === "auth/login"
			? "Halaman masuk → Pilih akun demo"
			: go.replace(/^.*? → /, same + " → ");
	// Match specific business failures before broad words such as "saldo" or "tanggal".
	const rules: [RegExp, string][] = [
		[
			/dokumen perlu persetujuan/i,
			"Manajemen → Modul lainnya → Dokumen saldo awal. Periksa dan setujui nomor pengajuan sebelum Akuntansi melakukan posting.",
		],
		[
			/rentang laporan|halaman tidak valid|filter lokasi/i,
			"Akun saat ini → Laporan dan ekspor. Mulai dari halaman pertama. Pilih jenis laporan lalu sesuaikan lokasi dan pastikan tanggal awal tidak melewati tanggal akhir.",
		],
		[
			/kontrak memerlukan CPO|tarif pajak di luar/i,
			"Sales → Pesanan pelanggan. Cocokkan produk CPO atau PK dan persentase pajak pada kontrak dengan dokumen yang disetujui.",
		],
		[
			/kunci (permintaan|perintah)|versi (asal|dokumen|payroll|persetujuan)|status belum siap posting|posting memakai|perintah memakai|transisi status|tindakan tidak tersedia/i,
			local +
				". Muat ulang daftar, buka nomor yang sama dan cek riwayat versi. Jika sudah diposting, jangan ulangi. Jika dikembalikan, penyusun memperbaiki pengajuan asal.",
		],
		[
			/satuan tidak aktif|satuan masih|aktifkan satuan|status aktif diperlukan|lokasi jual|gudang jual|pilih lokasi bahan|item bukan produk/i,
			"Admin → Master data. Cek unit, jenis barang, satuan aktif dan lokasi. Untuk penjualan pilih lokasi jual, bukan karantina atau transit. Muat ulang daftar pilihan sesudahnya.",
		],
		[
			/saldo awal memerlukan|akun dan unit|jurnal tidak seimbang|urutan valuasi|biaya sumber tidak ditemukan|biaya pengiriman asal|nominal subledger/i,
			"Akuntansi → Buku besar. Telusuri nomor asal dan bandingkan debit, kredit serta nilai per baris. Periksa akun di Master data bersama Admin. Tunda posting jika masih berbeda.",
		],
		[
			/draf milik|kepada penyusun|baris revisi|revisi harus|mendukung revisi/i,
			local +
				". Masuk sebagai pembuat dokumen awal. Buka riwayat dan periksa status. Untuk revisi gunakan nomor yang dikembalikan, pertahankan seluruh baris dan perbaiki sesuai catatan.",
		],
		[
			/jumlah desimal|lebih besar dari nol|harus positif|setelah pembulatan|terlalu kecil|angka di luar|kuantitas atau nilai|nilai harus antara|satu sampai 100/i,
			go +
				". Periksa nilai di setiap baris. Ketik angka tanpa Rp atau pemisah ribuan. Hapus baris kosong yang tidak dipakai dan cocokkan satuan sebelum menyimpan.",
		],
		[
			/kuantitas melampaui sumber|melampaui sisa PO|baris PO|sisa barang ditahan|isi hasil penerimaan/i,
			"Gudang → Sisa penerimaan PO. Cocokkan nomor dan baris pesanan. Kurangi jumlah yang sudah diterima dan ditahan. Gunakan sumber penahanan yang sama saat menyelesaikan sisanya.",
		],
		[
			/alokasi tagihan|utang sumber|selisih harga atau pajak|nilai tagihan/i,
			buy
				? "Akuntansi → Invoice pemasok. Cocokkan BPB, retur, harga dan pajak. Manajemen → Dokumen pengadaan. Konfirmasi selisih hanya setelah bukti sesuai."
				: "Finance → Invoice dan kas. Cocokkan nilai dengan bukti kendali dan sisa yang belum ditagih.",
		],
		[
			/pengajuan dari pengguna lain/i,
			"Manajemen → Dokumen pengadaan. Cari nomor yang diajukan penyusun lain. Jangan menyetujui pengajuan sendiri.",
		],
		[
			/dokumen sumber|baris sumber/i,
			go +
				". Pilih ulang dokumen asal terlebih dahulu, lalu pilih baris barang dari nomor tersebut dan periksa sisanya.",
		],
		[
			/sumber TBS|lokasi atau nomor lot|sumber olah ulang/i,
			"QC → Timbang TBS. Bedakan tiket kebun dan pembelian. Untuk olah ulang, Produksi → Pengolahan batch. Gunakan lot hasil keputusan QC di lokasi olah ulang.",
		],
		[
			/durasi kerja|waktu henti|jam olah|kapasitas|hasil CPO|neraca massa/i,
			"Produksi → Pengolahan batch → Catat pemakaian dan hasil. Cek jam efektif setelah waktu berhenti. Samakan satuan kg, lalu cocokkan total masukan dengan CPO, PK dan sisa proses.",
		],
		[
			/arah mutasi|status hasil|mutasi telah|sisa mutasi|rekening tujuan berbeda|kode rekening/i,
			"Treasury → Rekonsiliasi bank. Cocokkan arah, rekening, nomor bukti dan nilai yang belum dialokasikan. Untuk rekening perusahaan minta Admin memeriksa Kas dan bank. Jangan ulangi transfer.",
		],
		[
			/sisa kewajiban|jenis kewajiban/i,
			"Finance → Voucher dan rekonsiliasi. Pilih jenis utang dan penerima yang sesuai. Kurangi alokasi atau pembayaran sebelumnya, lalu periksa sisa per baris.",
		],
		[
			/utang gaji asal|potongan sudah disetor/i,
			"Finance → Payroll dan riwayat. Buka slip dan kewajiban asal. Cocokkan setoran bersama Treasury di Rekonsiliasi bank sebelum HRD mengajukan koreksi.",
		],
		[
			/aturan payroll|kategori biaya|jenis payroll/i,
			"Admin → Payroll dan riwayat. Periksa aturan yang berlaku pada bulan itu. HRD memeriksa jenis reguler atau THR serta pusat biaya asal.",
		],
		[
			/validasi dan tutup presensi|presensi karyawan belum|belum berisi karyawan|presensi yang belum dihitung/i,
			"HRGA → Karyawan dan presensi. Periksa kehadiran dan penempatan bulan itu. HRD memvalidasi rekap dan menutup presensi hanya bila lengkap, lalu memeriksa perhitungan tiap karyawan di Payroll dan riwayat.",
		],
		[
			/presensi atau lembur|jam lembur|lembur maksimal|catatan lapangan|catatan lapang/i,
			"Mandor → Presensi dan panen. Periksa tanggal, status dan jam regu. HRGA mencocokkan presensi kantor. HRD membandingkan kedua catatan sebelum menyetujui.",
		],
		[
			/identitas telah|nomor karyawan/i,
			"HRGA → Karyawan dan presensi. Cari nomor karyawan asal, lalu periksa Perubahan identitas. Hindari membuat karyawan kedua untuk orang yang sama.",
		],
		[
			/batch produksi tidak ditemukan/i,
			"Produksi → Riwayat produksi. Salin nomor batch yang sudah dibuka di unit dan bulan yang sesuai. Mandor kemudian memeriksa Presensi dan panen.",
		],
		[
			/dokumen induk/i,
			kind === "enrollment"
				? "HSE → Jadwal pelatihan. Buka jadwal yang masih aktif, lalu pilih kembali di Peserta dan sertifikasi."
				: "HRD → Kebutuhan tenaga kerja. Periksa persetujuan Manajemen dan status lowongan sebelum memilihnya di Rekrutmen dan pelamar.",
		],
		[
			/pelanggan berbeda|pelanggan harus sama|kontrak, jumlah|termin kontrak|versi efektif|termin invoice/i,
			"Sales → Pesanan pelanggan. Cocokkan pelanggan, tanggal berlaku dan termin pada kontrak serta pesanan. Finance hanya menggabungkan tagihan dengan pelanggan dan termin yang sama.",
		],
		[
			/sumber tagihan|tagihan awal|koreksi melebihi nilai|DP melebihi|ditagih di muka/i,
			"Finance → Invoice dan kas. Periksa rincian invoice terdahulu dan batas tagihan awal. Pilih satu sumber per baris dan kurangi uang muka yang sudah digunakan.",
		],
		[
			/sisa sengketa|sisa SO|SO belum|uang muka SO|saldo tersedia/i,
			sale
				? "Sales → Pesanan pelanggan. Cek sisa pesanan dan persetujuan. Gudang memeriksa cadangan dan sengketa di Pengiriman. Finance mencocokkan uang muka di Invoice dan kas."
				: go + ". Cocokkan saldo tersedia dengan alokasi sebelumnya.",
		],
		[
			/pilihan tidak sesuai/i,
			go +
				". Pilih ulang sumber di bagian atas formulir, lalu gunakan pilihan yang tersedia untuk unit dan status tersebut.",
		],
		[
			/payroll belum|status payroll/i,
			"HRD → Payroll dan riwayat. Cek status proses dan slip. Finance memverifikasi, Manajemen menyetujui, lalu Finance memposting versi yang disetujui.",
		],
	];
	if (
		status === 412 ||
		status === 409 ||
		status === 422 ||
		status === 400 ||
		status === 404
	) {
		const match = rules.find(([pattern]) => pattern.test(reason));
		if (match) return match[1];
	}

	if (status === 401 || (path === "auth/login" && status > 0 && status < 500))
		return "Halaman masuk → Pilih kembali akun yang ditugaskan dan unit yang benar. Setelah masuk, cek apakah dokumen sudah tersimpan.";
	if (status === 0 || status >= 500 || status === 429)
		return (
			local +
			". " +
			(write
				? "Hasil penyimpanan belum pasti. Setelah koneksi pulih, cari nomor atau bukti di riwayat sebelum mengirim ulang."
				: "Cek koneksi dan muat ulang. Jika masih gagal, beri Admin nama menu dan waktu kejadian.")
		);
	if (
		status === 403 ||
		/pemisahan|berbeda dari penyusun|menyetujui sendiri/i.test(reason)
	)
		return (
			go +
			". Minta petugas berwenang di unit yang sama membuka nomor ini. Untuk persetujuan gunakan peninjau yang berbeda dari pembuat. Jika menu tidak muncul, minta Admin memeriksa akses."
		);
	if (/Referensi sudah/i.test(reason) && /contract/.test(path + kind) && hr)
		return "HRGA → Kontrak kerja. Cari nomor yang sama, buka dokumen asal dan pilih Revisi tanggal kontrak jika tanggalnya salah. Jangan menduplikasi kontrak.";
	if (/persetujuan terpisah|independen/i.test(reason))
		return (
			go +
			". Minta peninjau yang berbeda dari penyusun membuka nomor yang sama dan memeriksa rinciannya."
		);
	if (
		/versi terbaru|sudah berubah|telah berubah|muat ulang|kedaluwarsa/i.test(
			reason,
		)
	)
		return (
			local +
			". Muat ulang dan cari nomor yang sama. Bandingkan status dan riwayat terbaru sebelum melanjutkan."
		);
	if (
		/sudah dipakai|sudah ada|duplikat|sudah terdaftar|sudah digunakan|sudah tercatat|sudah diposting|idempotens/i.test(
			reason,
		) &&
		!/penempatan|presensi/i.test(reason)
	)
		return (
			local +
			". Cari nomor yang sama di daftar atau riwayat. Jika sudah tersimpan, lanjutkan dari dokumen itu. Gunakan nomor baru hanya untuk transaksi berbeda."
		);
	if (/master|pusat biaya|mitra tidak aktif/i.test(reason))
		return "Admin → Master data. Periksa status, jenis, dan unit data yang dipilih. Setelah benar, kembali ke formulir asal dan muat ulang pilihan.";
	if (
		/periode.*(tutup|kunci|terbuka)|bulan.*terkunci/i.test(reason) &&
		!/cut.off|presensi/i.test(reason)
	)
		return "Akuntansi → Periode. Periksa bulan transaksi dan status pembukuan. Minta arahan koreksi untuk bulan tertutup. Jangan menggeser tanggal bukti asli.";
	if (hr) {
		if (/mendahului riwayat|lebih awal dari riwayat/i.test(reason))
			return (
				local +
				". Buka Riwayat dokumen. Tanggal tindakan minimal sama dengan tanggal terakhir. Jika riwayat salah, minta pembuat memeriksanya."
			);
		if (/cut.off|presensi.*ditutup/i.test(reason))
			return /contract/.test(path + kind)
				? "HRGA → Kontrak kerja → Revisi tanggal kontrak. Cocokkan dengan dokumen asli. Setelah disimpan, HRD membuka ulang nomor yang sama untuk menyetujui."
				: "HRD → Karyawan dan presensi → Cut-off presensi. Cek bulan dan unit. Untuk gaji yang sudah diposting, periksa koreksi di Payroll dan riwayat.";
		if (/penempatan|kontrak.*aktif/i.test(reason))
			return "HRGA → Karyawan dan presensi → Karyawan dan penempatan. Cocokkan tanggal dan hindari periode tumpang tindih. Jika kontrak belum disetujui, HRD memeriksa Kontrak kerja.";
		if (/kuota|pengganti|cuti/i.test(reason))
			return "HRGA → Cuti dan izin. Periksa kuota tahun terkait, jadwal pengganti dan tanggal cuti. HRD menilai kembali setelah data sesuai.";
		if (/APD|saldo lot/i.test(reason))
			return "Gudang → Stok → Saldo per lot. Cocokkan barang, lokasi dan jumlah. HSE memeriksa permintaan di Penyerahan APD sebelum Gudang memposting.";
		if (/PKWT|tanggal akhir|Berlaku sampai/i.test(reason))
			return "HRGA → Kontrak kerja. Isi Berlaku sampai sesuai kontrak, tidak lebih awal dari Tanggal efektif. Untuk pengajuan lama pilih Revisi tanggal kontrak.";
		if (/remedial|sertifikat|pelatihan/i.test(reason))
			return "HSE → Peserta dan sertifikasi. Periksa peserta, nomor percobaan dan hasil terakhir. Jika statusnya Eskalasi HRD, minta HRD mencatat tindak lanjut.";
		if (/lowongan|gaji yang ditawarkan/i.test(reason))
			return "HRD → Kebutuhan tenaga kerja. Cocokkan status lowongan dan gaji yang disetujui Manajemen sebelum melanjutkan di Rekrutmen dan pelamar.";
		if (
			/posting|slip|verifikasi|alokasi|koreksi|komponen/i.test(reason) &&
			path.startsWith("payroll")
		)
			return (
				go +
				". Buka proses asal sesuai bulan dan karyawan. HRD mengajukan, Finance memverifikasi, Manajemen menyetujui, lalu Finance memposting satu kali."
			);
	}
	if (buy) {
		if (/anggaran|plafon|pagu/i.test(reason))
			return "Manajemen → Anggaran. Bandingkan sisa dan nilai yang sudah terikat. Gudang memeriksa jumlah serta harga di Permintaan pembelian. Admin memeriksa pagu yang disahkan.";
		if (/timbang|inspeksi|grading|tiket/i.test(reason))
			return "QC → Pengesahan timbang. Cocokkan tiket, pemasok, dan pesanan. Gudang lalu memilih tiket yang belum terpakai di Penerimaan barang.";
		if (/retur|BPB|sisa penerimaan|ditagih/i.test(reason))
			return "Gudang → Penerimaan barang. Periksa jumlah diterima, ditahan dan diretur. Akuntansi mencocokkan sisa yang belum ditagih di Invoice pemasok.";
		if (/penawaran|RFQ|pemasok.*berbeda/i.test(reason))
			return "Pengadaan → Penawaran pemasok. Cocokkan permintaan, vendor dan rincian harga sebelum melanjutkan ke Pesanan pembelian.";
	}
	if (path === "production" || path.startsWith("production/")) {
		if (/Batch sudah diolah/i.test(reason))
			return "Produksi → Riwayat produksi. Buka nomor batch dan cocokkan bahan serta hasil. Jangan catat pemakaian kedua kali.";
		if (/Alokasi payroll berubah/i.test(reason))
			return "Manajemen → Tinjauan biaya. Kembalikan laporan. Produksi memeriksa alokasi terbaru dan mengajukan ulang sebelum persetujuan.";
		if (/mutasi|kronologi/i.test(reason))
			return "Gudang → Stok → Mutasi stok. Cocokkan tanggal mutasi terakhir dengan bukti. Produksi memeriksa urutan pemakaian di Pengolahan batch.";
		if (/tiket|timbang|grading|bruto|tara/i.test(reason))
			return "QC → Timbang TBS. Cek berat, potongan dan keputusan. Gudang menerima tiket kebun yang lolos satu kali. Untuk pembelian, gunakan Penerimaan barang.";
		if (
			/saldo|lot bahan|bahan baku|stok/i.test(reason) &&
			path.endsWith("/process")
		)
			return "Gudang → Stok → Saldo per lot. Cek TBS, lokasi dan sisa. Jika kosong, cek penerimaan kebun atau BPB pemasok. Produksi lalu memuat ulang Pengolahan batch.";
		if (/karantina|rilis|disposisi|mutu/i.test(reason))
			return "QC → Hasil dan karantina. Cocokkan nomor batch dan sisa sebelum mencatat keputusan di Pemeriksaan mutu.";
		if (/biaya|final|persetujuan|disetujui manajer|laporan belum/i.test(reason))
			return "Produksi → Tinjauan biaya. Cek pengajuan terakhir dan catatan revisi. Manajemen meninjau, lalu Akuntansi memeriksa jurnal sebelum posting.";
	}
	if (sale) {
		if (/limit kredit/i.test(reason))
			return "Manajemen → Pesanan pelanggan. Cek batas pelanggan dan minta Finance mencocokkan piutang di Invoice dan kas. Sales memeriksa nilai pesanan sebelum mengajukan ulang.";
		if (/versi.*kontrak|versi efektif/i.test(reason))
			return "Sales → Pesanan pelanggan. Buka kontrak pelanggan dan cocokkan urutan versi, tanggal berlaku, serta baris pesanan.";
		if (/karantina/i.test(reason))
			return "QC → Modul lainnya → Pendapatan → Pengiriman. Cari retur asal dan bandingkan sisa karantina dengan jumlah yang diperiksa.";
		if (/retur melebihi/i.test(reason))
			return "Gudang → Pengiriman. Cocokkan jumlah yang diterima pelanggan dan kurangi retur sebelumnya sebelum mengisi jumlah retur.";
		if (/stok|rilis|cadangan|reservasi|mutu/i.test(reason))
			return "Gudang → Stok → Saldo per lot. Cek produk, mutu dan jumlah yang belum dicadangkan. QC memeriksa Hasil dan karantina. Gudang lalu mengecek Pengiriman.";
		if (/bukti|serah|pengiriman|penyerahan|kendali/i.test(reason))
			return "Gudang → Pengiriman. Cocokkan pesanan, surat jalan dan jumlah yang diterima. Finance mencocokkan bukti yang belum ditagih di Invoice dan kas.";
		if (/refund.*dibayar/i.test(reason))
			return "Treasury → Invoice dan kas. Periksa bukti pembayaran dan status refund. Jangan membayar ulang. Jika belum disetujui, minta Manajemen meninjau permintaan.";
		if (/dana|alokasi|saldo invoice|penerimaan uang/i.test(reason))
			return "Treasury → Invoice dan kas. Cocokkan penerimaan bank dan pelanggan. Finance lalu memeriksa sisa invoice dan riwayat alokasi. Jangan catat uang masuk lagi.";
		if (/refund|pengembalian dana/i.test(reason))
			return "Finance → Invoice dan kas. Cari permintaan pengembalian dan sisa dana. Manajemen menyetujui sebelum Treasury membayar. Cek bukti transfer sebelumnya.";
		if (/kredit|retur/i.test(reason))
			return "Gudang → Pengiriman. Cocokkan retur dengan penyerahan asal. QC memeriksa barang, lalu Finance mengecek nota kredit di Invoice dan kas.";
	}
	if (path === "finance" || path.startsWith("finance/")) {
		if (/tujuan|penerima/i.test(reason))
			return "Treasury → Kas dan bank. Periksa jenis kewajiban dan rekening penerima terverifikasi. Finance kemudian memeriksa voucher yang sama.";
		if (
			/transfer|percobaan|bank|saldo|dana|pembayaran|belum pasti/i.test(reason)
		)
			return "Treasury → Rekonsiliasi bank. Cocokkan bukti dan mutasi rekening. Finance memeriksa status voucher yang sama. Jangan ulangi transfer selama hasilnya belum pasti.";
		if (/voucher|persetujuan/i.test(reason))
			return "Finance → Voucher dan rekonsiliasi. Cek kewajiban dan status pengajuan. Manajemen memeriksa Voucher pembayaran sebelum Finance mengeksekusi.";
	}
	if (/persetujuan|belum disetujui/i.test(reason) && buy)
		return "Manajemen → Dokumen pengadaan. Buka nomor terkait, periksa pengajuan dan catatan revisi. Pembuat memperbaiki dokumen yang dikembalikan.";
	if (/stok|saldo lot/i.test(reason))
		return "Gudang → Stok. Bandingkan Saldo per lot dengan Mutasi stok untuk barang dan lokasi yang sama.";
	if (path.startsWith("reports"))
		return (
			local +
			". Periksa jenis laporan, unit, tanggal awal dan akhir. Persempit rentang sebelum mengunduh ulang."
		);
	if (status === 404)
		return (
			local +
			". Cari nomor asli di unit yang sesuai. Jika dokumen tidak terlihat, minta pembuat memeriksa nomor dan statusnya."
		);
	if (/tanggal|periode|bulan|hari/i.test(reason))
		return (
			go +
			". Cocokkan tanggal formulir dengan bukti dan riwayat dokumen terkait sebelum menyimpan."
		);
	if (status === 422 || status === 400)
		return (
			go +
			". Periksa kolom yang disebut di atas, satuan dan pilihan wajib. Gunakan data dari dokumen asal di unit yang sama."
		);
	return (
		go +
		". " +
		(write
			? "Buka dokumen asal. Periksa nomor, status terakhir dan catatan pemeriksa sebelum melanjutkan."
			: "Cek unit dan filter, lalu muat ulang.") +
		" Jika masih terhambat, sampaikan menu dan pesan ini kepada Admin."
	);
}
export function explain(
	path: string,
	status: number,
	message: string,
	write: boolean,
) {
	const reason = message || "Layanan belum memberikan hasil.";
	const kind = new URLSearchParams(location.search).get("kind") || "";
	return (
		reason +
		"\nLangkah berikutnya\n" +
		guidance(path, status, reason, kind, write)
	);
}
