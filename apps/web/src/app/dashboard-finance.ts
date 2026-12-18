import { journalLink } from "./destinations";
import {
	amount, part, countPart, units, monthName,
	browse as go,
	budgetPanel,
	date,
	fixed,
	line,
	priorities,
	read,
	register,
	rows,
	rupiah,
	stat,
	sum,
	to,
	type Board,
	type Line,
	type Panel,
} from "./dashboard-model";
import type { User, CellRow as Row } from "./workspace-api";
const bankLink = (r: Row) => to("finance&bankTxId=" + r.id + "#rekonsiliasi");
export async function treasury(): Promise<Board> {
	const { banks, statements, vouchers, attempts } = await read("finance");
	const pending = statements.filter((s) => Number(s.clearing) !== 0);
	const unknown = attempts.filter((s) =>
		["pending", "unknown"].includes(String(s.status)),
	);
	const account = to("finance#rekening");
	const vouchersUrl = to("finance#voucher");
 const dates=[...new Set(statements.map(s=>String(s.date)))].sort().slice(-5);
 const outgoing=dates.map(day=>part(date(day),sum(statements.filter(s=>s.date===day && ["out","refund"].includes(String(s.direction))),"amount")));
	return {
		action: go("Rekonsiliasi mutasi", "finance#rekonsiliasi"),
		metrics: [
			stat(
				"Dana tersedia",
				rupiah(banks, "available"),
				banks.length + " rekening perusahaan",
				"finance",
				account,
			),
			stat(
				"Saldo buku",
				rupiah(banks, "book_balance"),
				"Sebelum reservasi",
				"ledger",
				account,
			),
			stat(
				"Dana direservasi",
				rupiah(banks, "reserved"),
				unknown.length + " transfer perlu dicek",
				"contract",
				vouchersUrl,
			),
			stat(
				"Belum dialokasikan",
				pending.length,
				"Dari " + statements.length + " mutasi",
				"documents",
				to("finance#rekonsiliasi"),
			),
		],
		flow: [
			go("Dana tersedia", "finance#rekening"),
			go("Periksa voucher", "finance#voucher"),
			go("Rekonsiliasi", "finance#rekonsiliasi"),
			go("Buku besar", "ledger"),
		],
		panels: [
			{
				title: "Mutasi rekening",
    breakdown:outgoing.length?{kind:"trend",label:"Pengeluaran pada "+dates.length+" hari mutasi terakhir",segments:outgoing}:undefined,
				link: register("finance#rekonsiliasi"),
				lines: priorities(
					statements.map((r) =>
						line(
							r.reference,
							date(r.date) +
								" · " +
								r.bank +
								" · " +
								(Number(r.clearing) !== 0
									? "Sisa " + amount(r.clearing)
									: "Teralokasi"),
							(r.direction === "in" ? "+" : "−") + amount(r.amount),
							bankLink(r),
							Number(r.clearing) !== 0,
						),
					),
				),
			},
			{
				title: "Dana per rekening",
    breakdown:banks.length?{kind:"donut",unit:"money",label:"Saldo buku seluruh rekening",
     segments:[part("Tersedia",sum(banks,"available")),part("Direservasi",sum(banks,"reserved"))]}:undefined,
				link: register("finance#rekening"),
				lines: banks.map((b) =>
					line(b.code, String(b.name), amount(b.available), account),
				),
			},
			{
				title: "Status voucher",
				link: register("finance#voucher"),
				lines: vouchers.map((r) =>
					line(
						r.reference,
						"Pembayaran",
						(
							{
								submitted: "Diajukan",
								approved: "Disetujui",
								paid: "Dibayar",
								rejected: "Ditolak",
								settled: "Diselesaikan",
								partial: "Sebagian",
							} as Record<string, string>
						)[String(r.state)] ?? r.state,
						vouchersUrl,
					),
				),
			},
		],
	};
}
export async function books(user: User): Promise<Board> {
	const audit = user.role === "auditor";
	const [trial, journal, periods, opening] = await Promise.all([
		rows("accounting/trial-balance"),
		rows("accounting/journals"),
		rows("accounting/periods"),
		audit ? [] : rows("documents"),
	]);
	const debit = sum(trial, "debit"),
		credit = sum(trial, "credit");
	const active = trial.filter((r) => Number(r.debit) || Number(r.credit));
	const ledger = to("ledger"),
		entries = to("ledger#jurnal");
	const grouped = new Map<Row[string], Row[]>();
	for (const r of journal) {
		const items = grouped.get(r.id) ?? [];
		items.push(r);
		grouped.set(r.id, items);
	}
	const counts=new Map<string,number>();
 for(const [r] of grouped.values()){
  const label=r.payroll_id||r.correction_id?"Penggajian":r.production_id?"Produksi":
   r.purchase_id?"Pengadaan":r.sale_id?"Penjualan":r.bank_tx_id||r.settlement_id?"Kas dan bank":"Lainnya";
  counts.set(label,(counts.get(label)??0)+1);
 }
 const sources: Panel = {
		title: "Jejak dokumen sumber",
  breakdown:counts.size?{kind:"donut",unit:"count",label:"Jumlah jurnal unik per sumber",segments:[...counts].map(([label,n])=>countPart(label,n))}:undefined,
		link: go("Semua jurnal", "ledger#jurnal"),
		lines: [...grouped.values()].map((items) => {
			const r = items[0];
			const link =
				(r.hr_issue_id && !user.permissions.includes("post")) ||
				((r.bank_tx_id || r.settlement_id) && !user.permissions.includes("finance.read")) ||
				((r.payroll_id || r.correction_id) && !user.permissions.includes("payroll.read"))
					? entries
					: journalLink(r) ?? entries;
			return line(
				r.document_number ?? "Jurnal " + r.id,
				"Jurnal " + r.id + " · " + items.length + " baris · Debit",
				rupiah(items, "debit"),
				link,
			);
		}),
	};
	const balances: Panel = {
		title: "Saldo debit − kredit",
  breakdown:active.length?{kind:"bar",label:"Akun dengan pergerakan debit terbesar",
   segments:active.map(r=>part(String(r.code)+" · "+r.name,units(r.debit))).filter(s=>s.size>0n)
    .sort((a,b)=>a.size===b.size?0:a.size>b.size?-1:1).slice(0,4)}:undefined,
		link: go("Neraca saldo", "ledger"),
		lines: active.map((r) =>
			line(
				r.name,
				"Akun " + r.code,
				amount(r.balance),
				to("ledger&account=" + encodeURIComponent(String(r.code))),
			),
		),
	};
	const dates: Panel = {
		title: "Periode seluruh unit",
		link: register("periods"),
		lines: periods.map((r) =>
			line(
				monthName(r.month_key),
				"Periode akuntansi",
				Number(r.closed) ? "Ditutup" : "Terbuka",
				to("periods"),
			),
		),
	};
	const ready = opening.filter((d) => d.state === "approved");
	const posting: Panel = {
		title: "Saldo awal siap diposting",
		lines: ready.map((r) =>
			line(
				r.number,
				date(r.date, true),
				amount(r.amount),
				"/workspace?doc=" + r.id,
				true,
			),
		),
		link: register("documents"),
	};
	const totalDebit = stat(
			"Total debit",
			amount(fixed(debit)),
			"Kumulatif · " + user.unit,
			"ledger",
			ledger,
		),
		totalCredit = stat(
			"Total kredit",
			amount(fixed(credit)),
			"Kumulatif · " + user.unit,
			"ledger",
			ledger,
		);
	const check = stat(
		"Selisih",
		amount(fixed(debit - credit)),
		debit === credit ? "Debit dan kredit seimbang" : "Perlu pemeriksaan",
		"support",
		ledger,
	);
	const count = stat(
		"Jurnal terlihat",
		grouped.size,
		journal.length + " baris pencatatan",
		"documents",
		entries,
	);
	return {
		action: audit
			? go("Telusuri jurnal", "ledger#jurnal")
			: go("Buka neraca saldo", "ledger"),
		metrics: audit
			? [count, check, totalDebit, totalCredit]
			: [totalDebit, totalCredit, check, count],
		flow: audit
			? [
					go("Jurnal", "ledger#jurnal"),
					go("Stok per lot", "stock"),
					go("Rekonsiliasi", "finance#rekonsiliasi"),
					go("Ekspor laporan", "reports"),
				]
			: [
					go("Invoice pemasok", "purchase&create=INV"),
					go("Tinjau biaya", "production#biaya"),
					go("Jurnal", "ledger#jurnal"),
					go("Periode", "periods"),
				],
		panels: audit
			? [sources, dates, balances]
			: [...(ready.length ? [posting] : []), balances, dates, sources],
	};
}
export async function management(user: User, queue: Line[]): Promise<Board> {
	const [buy, finance, sales, payroll, opening] = await Promise.all([
		read("purchase"),
		read("finance"),
		read("sales"),
		read("payroll"),
		rows("documents"),
	]);
	const pending = opening
		.filter((r) => r.state === "submitted" && r.created_by !== user.id)
		.map((r) =>
			line(
				"Saldo awal · " + r.number,
				date(r.date, true),
				amount(r.amount),
				"/workspace?doc=" + r.id,
				true,
			),
		);
	const actions = [...queue, ...pending];
	const runs = payroll.runs;
	const decisions: Panel = {
		title: "Perlu perhatian Anda",
		id: "keputusan",
		link: go("Lihat tugas", "profile"),
		lines: actions,
		empty:
			"Tidak ada tugas tertunda. Pengajuan dan pengingat akan muncul di sini.",
	};
	return {
		action: actions.length
			? ["Tinjau "+actions.length+" tugas", "#keputusan"]
			: go("Buka laporan", "reports"),
		metrics: [
			stat(
				"Perlu tindakan",
				actions.length,
				"Lintas siklus",
				"profile",
				"#keputusan",
			),
			stat(
				"Dana tersedia",
				rupiah(finance.banks, "available"),
				finance.banks.length + " rekening",
				"finance",
				to("finance#rekening"),
			),
			stat(
				"Utang pemasok",
				rupiah(buy.ap, "outstanding_amount"),
				buy.ap.filter((r) => Number(r.outstanding_amount) > 0).length +
					" invoice terbuka",
				"purchase",
				to("purchase#utang"),
			),
			stat(
				"Piutang pelanggan",
				rupiah(sales.invoices, "outstanding"),
				sales.invoices.filter((r) => Number(r.outstanding) > 0).length +
					" invoice terbuka",
				"sales",
				to("sales&area=laporan"),
			),
		],
		flow: [
			go("Pengadaan", "purchase#dokumen-beli"),
			go("Biaya produksi", "production#biaya"),
			go("Penjualan", "sales"),
			go("Payroll", "payroll"),
		],
		panels: [
			decisions,
			budgetPanel(buy.budgets),
			{
				title: "Pemantauan payroll",
				link: register("payroll"),
				lines: runs.map((r) =>
					line(
						monthName(r.month_key),
						r.kind === "thr" ? "THR" : "Reguler",
						(
							{
								draft: "Draf",
								verified: "Diverifikasi",
								approved: "Disetujui",
								posted: "Terposting",
								returned: "Perlu revisi",
							} as Record<string, string>
						)[String(r.state)] ?? r.state,
						to("payroll&runId=" + r.id),
						r.state === "verified",
					),
				),
			},
			{
				title: "Kewajiban pembayaran",
    breakdown:finance.liabilities.some(l=>Number(l.outstanding_amount)>0)?{kind:"bar",label:"Saldo yang belum dibayarkan",
     segments:[["AP","Pemasok"],["SALARY","Gaji"],["DEDUCTION","Potongan"]].map(([key,label])=>
      part(label,sum(finance.liabilities.filter(l=>l.kind===key),"outstanding_amount")))}:undefined,
				link: register("finance#kewajiban"),
				lines: finance.liabilities
					.filter((r) => Number(r.outstanding_amount) > 0)
					.map((r) =>
						line(
							r.source,
							String(r.payee),
							amount(r.outstanding_amount),
							to("finance#kewajiban"),
						),
					),
			},
		],
	};
}
