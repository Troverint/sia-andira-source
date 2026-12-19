// Replay a third synthetic batch only in memory. No requests hit the deployed demo.
import worker from "./dist/server/index.js";
import { database } from "./mock-d1.mjs";
import assert from "node:assert/strict";
import {mock} from "node:test";
mock.timers.enable({apis:["Date"],now:new Date("2026-12-13T02:00:00Z").getTime()});
const DB = database(),
	origin = "https://demo.invalid";
const pool = { query: (sql, args = []) => DB.db.prepare(sql).all(...args) };
const cookies = new Map();
const extra = true,
	prefix = "TEST-2612",
	purchased = "1000",
	cpo = "210",
	kernel = "50",
	day = "2026-12-13",
	note = "Latihan empat siklus PKS Desember 2026";
const ref = (tag) => prefix + "-" + tag;
async function post(role, path, payload, version?, token?) {
	const headers = {
		origin,
		"x-andira-client": "portal",
		"content-type": "application/json",
	};
	if (!cookies.has(role)) {
		const login = await worker.fetch(
			new Request(origin + "/api/v1/auth/login", {
				method: "POST",
				headers,
				body: JSON.stringify({ demoRole: role }),
			}),
			{ DB },
		);
		assert.equal(login.status, 200, role);
		cookies.set(role, login.headers.get("set-cookie").split(";")[0]);
	}
	headers.cookie = cookies.get(role);
	if (version) headers["if-match"] = '"' + version + '"';
	if (token) headers["idempotency-key"] = ref(token);
	const r = await worker.fetch(
		new Request(origin + "/api/v1/" + path, {
			method: payload===undefined?"GET":"POST",
			headers,
			body: JSON.stringify(payload),
		}),
		{ DB },
	);
	const reply = await r.json();
	if (r.status !== 200)
		throw Error(path + " (" + r.status + ") " + reply.message);
	return reply;
}
await post("admin", "auth/logout", {});
cookies.clear();
DB.db.exec(
	"UPDATE anggaran_pembelian SET ceiling=30000000 WHERE month_key='2026-12'",
);
const watched=["tujuan_pembayaran","voucher_pembayaran","rincian_voucher_pembayaran","percobaan_pembayaran","pembayaran","dokumen_penjualan","pencatatan_transaksi","mutasi_persediaan","persediaan","riwayat_pemenuhan_pesanan","jurnal","jurnal_baris","utang_piutang","pengalihan_kendali","rincian_pesanan_penjualan","pencadangan_persediaan","surat_jalan","faktur_penjualan","rincian_faktur_penjualan","dana_pelanggan","alokasi_pembayaran","mutasi_bank","kas_bank"];
function snapshot(){
 return watched.map(t=>JSON.stringify(DB.db.prepare("SELECT * FROM "+t+" ORDER BY rowid").all()));
}
let retries=0;
const doc = async(role: string, path: string, tag: string, fields: Fields) =>{
 const payload={reference:ref(tag), date:day, note,...fields};
 if(process.env.TEST_PARTIAL && path==="sales/dispatch"){
   const part={...payload,qty:"2"};
   await post(role,path,part);
   const snap=snapshot();
   await assert.rejects(post(role,path,{...part,reference:ref(tag+"-OTHER")}),/409/);
   assert.deepEqual(snapshot(),snap);
   await post(role,path,{...part,reference:ref(tag+"-NEXT"),evidence:"OTHER-PROOF"});
   assert.equal(DB.db.prepare("SELECT SUM(qty) n FROM surat_jalan WHERE reservation_id=?").get(fields.reservationId).n,4);
   console.log("Partial dispatch OK");process.exit(0);
 }
 const first=await post(role,path,payload);
 if(!path.startsWith("sales/"))return first;
 const before=snapshot();
 const again=await post(role,path,payload);
 assert.equal(first.id,again.id,path);
 assert.deepEqual(before,snapshot(),path+" repeated");
 await assert.rejects(post(role,path,{...payload,note:"changed"}),/409/);
 if(["sales/dispatch","sales/delivery","sales/invoices","sales/receipts","sales/allocate","sales/reserve"].includes(path)){
 await assert.rejects(post(role,path,{...payload,reference:ref(tag+"-COPY")}),/409/);
 }
 if(path==="sales/receipts")await assert.rejects(post(role,path,{...payload,reference:ref(tag+"-NEW"),bankRef:ref(tag+"-BANK")}),/409/);
 assert.deepEqual(before,snapshot(),path+" changed");
 retries++;
 return first;
};
async function one(sql: string, args: unknown[] = []) {
	return (await pool.query(sql, args))[0];
}
async function purchase(
	kind: string,
	role: string,
	path: string,
	fields: Fields,
) {
	const found = await one(
		"SELECT id,note FROM dokumen_pengadaan WHERE unit_code='PKS' AND kind=? AND reference=?",
		[kind, ref(kind)],
	);
	if (found) {
		assert.equal(found.note, note, "Referensi pembelian sudah dipakai");
		return found.id as number;
	}
	return (await doc(role, "purchase/" + path, kind, fields)).id as number;
}
const firstLine = async (id: number) =>
	(
		await one(
			"SELECT id FROM rincian_pengadaan WHERE doc_id=? ORDER BY id LIMIT 1",
			[id],
		)
	).id;
async function purchaseState(id: number) {
	return one("SELECT state,version FROM dokumen_pengadaan WHERE id=?", [id]);
}
async function approve(id: number) {
	const row = await purchaseState(id);
	if (row.state === "submitted")
		await post(
			"manajer",
			"purchase/documents/" + id + "/approve",
			{ note, acceptVariance: true },
			row.version,
		);
}
async function postPurchase(
	role: string,
	path: string,
	id: number,
	key: string,
) {
	const row = await purchaseState(id);
	if (row.state !== "posted")
		await post(
			role,
			"purchase/" + path + "/" + id + "/post",
			{},
			row.version,
			key,
		);
}
async function seedPeople() {
	const staff = await one(
		"SELECT id FROM karyawan WHERE unit_code='PKS' AND number='DEMO-PKS-01'",
	);
	assert.ok(staff, "Teknisi latihan belum tersedia.");
	const create = (role: string, kind: string, tag: string, fields: Fields) =>
		post(role, "support/" + kind, { reference: ref(tag), day, ...fields });
	async function firstAction(
		role: string,
		id: number,
		action: string,
		fields: Fields = {},
	) {
		const row = await one("SELECT version FROM dokumen_sdm WHERE id=?", [id]);
		if (row.version === 1)
			await post(role, "support/records/" + id + "/" + action, {
				day,
				note,
				version: 1,
				...fields,
			});
	}
	const job = await create("hrd", "vacancy", "LOWONGAN", {
 grade:"G2", headcount:2,
		title: "Operator pemurnian (latihan)",
		salary: "5000000",
	});
	await firstAction("manajer", job.id, "approve");
	const offer = await create("hrd", "candidate", "PELAMAR-A", {
		parentId: job.id,
		title: "Wulan (Latihan)",
	});
	await firstAction("hrd", offer.id, "offer", { offeredSalary: "5000000" });
	await create("hrd", "candidate", "PELAMAR-B", {
		parentId: job.id,
		title: "Doni (Latihan)",
	});
	const employeeId = staff.id;
	await create("hrga", "bpjs", "BPJS", {
		employeeId,
		title: "TEST-2612-01",
		program: "Kesehatan",
	});
	const course = await create("hse", "course", "KELAS", {
		title: "Orientasi K3 pabrik (latihan)",
		category: "K3",
	});
	const enrolled = await create("hse", "enrollment", "PESERTA", {
		parentId: course.id,
		employeeId,
	});
	await firstAction("hse", enrolled.id, "fail");
	await create("hse", "safety", "INSPEKSI", {
		title: "Inspeksi area penerimaan (latihan)",
		note: "Rambu perlu diganti",
	});
	await create("hrd", "performance", "KPI", {
		employeeId,
		title: "Evaluasi teknisi Desember",
		kpi: "85",
		competency: "90",
		note: "Latihan evaluasi teknisi",
	});
}
async function seed() {
	const payroll = await one(
		"SELECT r.id,r.state,r.version FROM penggajian r JOIN log_audit a ON a.unit_code=r.unit_code AND a.action='demo.payroll.period' AND a.details=CAST(r.id AS CHAR) WHERE r.unit_code='PKS' AND r.kind='regular' AND r.month_key='2026-12'",
	);
	assert.ok(payroll, "Payroll demo Desember 2026 belum tersedia.");
	if (extra) {
		const done = await one(
			"SELECT id FROM dokumen_penjualan WHERE unit_code='PKS' AND reference=?",
			[ref("PELUNASAN-CPO")],
		);
		if (done) {
			console.log("Duplikasi transaksi tidak terjadi.");
			return;
		}
	}
	const completed = await one(
		"SELECT s.id FROM pembayaran s JOIN percobaan_pembayaran a ON a.id=s.attempt_id JOIN rincian_voucher_pembayaran l ON l.id=a.line_id JOIN voucher_pembayaran v ON v.id=l.voucher_id WHERE v.unit_code='PKS' AND v.reference=? AND a.command_key=?",
		[ref("VOUCHER"), ref("EKSEKUSI")],
	);
	if (completed) {
		console.log(
			"Demo sudah lengkap. Payroll",
			payroll.id,
			"· penyelesaian voucher",
			completed.id,
		);
		return;
	}
	const period = await one(
		"SELECT closed FROM periode_akuntansi WHERE month_key='2026-12'",
	);
	assert.ok(period && !period.closed, "Periode Desember 2026 harus terbuka.");
	const records = await pool.query(
		"SELECT id,code FROM data_induk WHERE unit_code='PKS' AND active=1 AND code IN ('OPS','TBS','GD01','V001','CPO','PK')",
	);
	const m = Object.fromEntries(
		records.map((x: { id: number; code: string }) => [x.code, x.id]),
	);
	assert.equal(Object.keys(m).length, 6, "Master unit PKS belum lengkap");
	const budgetSql =
		"SELECT id FROM anggaran_pembelian WHERE center_id=? AND month_key='2026-12'";
	let budget = await one(budgetSql, [m.OPS]);
	if (!budget) {
		await post("admin", "purchase/budgets", {
			centerId: m.OPS,
			month: "2026-12",
			ceiling: "10000000",
			note,
		});
		budget = await one(budgetSql, [m.OPS]);
	}
	const pr = await purchase("PR", "gudang", "requests", {
		budgetId: budget.id,
		dueDate: day,
		lines: [{ itemId: m.TBS, qty: purchased, price: "3000" }],
	});
	if ((await purchaseState(pr)).state === "submitted") {
		const edit = {
			note,
			lines: [{ id: await firstLine(pr), qty: purchased, price: "3000" }],
		};
		await post("gudang", "purchase/documents/" + pr + "/revise", edit, 1);
		await assert.rejects(
			post("manajer", "purchase/documents/" + pr + "/approve", { note }, 1),
			/412/,
		);
	}
	await approve(pr);
	const rfq = await purchase("RFQ", "pengadaan", "rfqs", { parentId: pr });
	const quote = await purchase("QUOTE", "pengadaan", "quotes", {
		parentId: rfq,
		vendorId: m.V001,
		lines: [{ lineId: await firstLine(pr), qty: purchased, price: "3000" }],
	});
	const po = await purchase("PO", "pengadaan", "orders", {
		parentId: quote,
		locationId: m.GD01,
		dueDate: day,
		lines: [{ lineId: await firstLine(quote), qty: purchased, price: "3000" }],
	});
	await approve(po);
	const order = await purchaseState(po);
	if (order.state === "approved")
		await post(
			"pengadaan",
			"purchase/documents/" + po + "/send",
			{},
			order.version,
		);
	const ticket =
		(await one(
			"SELECT id FROM pemeriksaan_penerimaan WHERE unit_code='PKS' AND ticket=?",
			[ref("TIMBANG")],
		)) ??
		(await doc("qc", "purchase/inspections", "TIMBANG", {
			ticket: ref("TIMBANG"),
			source: "purchase",
			vendorId: m.V001,
			gross: extra ? "2150" : "3100",
			tare: "1100",
			deduction: extra ? "50" : "0",
			time: "08:00",
			origin: "Kebun pemasok demo",
			vehicle: extra ? "Truk latihan 03" : "Truk demo 01",
			driver: "Petugas demo",
			bunches: extra ? 55 : 100,
			decision: "accept",
		}));
	const bpb = await purchase("BPB", "gudang", "receipts", {
		parentId: po,
		lineId: await firstLine(po),
		lot: ref("TBS"),
		accepted: purchased,
		held: "0",
		rejected: "0",
		inspectionId: ticket.id,
	});
	await postPurchase("gudang", "receipts", bpb, "POST-BPB");
	const bill = await purchase("INV", "akuntansi", "invoices", {
		vendorId: m.V001,
		dueDate: "2026-12-28",
		lines: [{ receiptId: bpb, qty: purchased, price: "3000" }],
	});
	await approve(bill);
	await postPurchase("akuntansi", "invoices", bill, "POST-INV");

	const batch =
		(await one(
			"SELECT b.id FROM batch_produksi b JOIN batch_biaya_tenaga_kerja p ON p.id=b.id WHERE p.unit_code='PKS' AND p.reference=?",
			[ref("OLAH")],
		)) ??
		(await doc("produksi", "production/batches", "OLAH", {
			centerId: m.OPS,
			minutes: 120,
			shift: "Shift 1",
		}));
	if (!extra) {
		const tech = await one(
			"SELECT l.*,e.number FROM rincian_penggajian l JOIN karyawan e ON e.id=l.employee_id WHERE l.run_id=? AND e.number='DEMO-PKS-02'",
			[payroll.id],
		);
		assert.ok(tech, "Slip teknisi demo tidak ditemukan.");
		const allocations = await pool.query(
			"SELECT category,amount,batch_id FROM alokasi_biaya_tk WHERE line_id=?",
			[tech.id],
		);
		if (
			!allocations.some((a: { batch_id: number }) => a.batch_id === batch.id)
		) {
			assert.ok(
				payroll.state === "draft" &&
					allocations.length === 1 &&
					allocations[0].category === "overhead" &&
					allocations[0].amount === "5600000.00" &&
					tech.gross === "5600000.00",
				"Alokasi teknisi telah berubah. Periksa alokasi payroll sebelum menghubungkan batch.",
			);
			await post(
				"hrd",
				"payroll/runs/" + payroll.id + "/calculate",
				{
					employeeId: tech.employee_id,
					allowance: tech.allowance,
					withholding: tech.withholding,
					note,
					allocations: [
						{
							category: "batch",
							batchId: batch.id,
							centerId: m.OPS,
							hours: "2",
							amount: "200000",
						},
						{ category: "overhead", centerId: m.OPS, amount: "5400000" },
					],
				},
				payroll.version,
			);
		}
	}
	const change = {
		batchId: batch.id,
		version: 1,
		shift: "Shift 2",
		minutes: 120,
		downtime: 0,
	};
	if (
		(await one("SELECT state FROM batch_produksi WHERE id=?", [batch.id]))
			.state === "draft"
	)
		await post("produksi", "production/revise", change);
	await assert.rejects(post("produksi", "production/revise", change), /409/);
	if((await one("SELECT state FROM batch_produksi WHERE id=?",[batch.id])).state==="draft"){
  const invalid={reference:ref("INVALID-OUTPUT"),date:day,note,version:2,batchId:batch.id,inputs:[{itemId:m.TBS,locationId:m.GD01,lot:ref("TBS"),qty:purchased}],outputs:[{item:"CPO",qty:purchased},{item:"PK",qty:"0.001"}]};
  const before=snapshot();
  await assert.rejects(post("produksi","production/process",invalid),/422.*neraca massa/);
  assert.deepEqual(snapshot(),before);
  const short=await post("produksi","production/batches",{reference:ref("MINUTES"),date:day,centerId:m.OPS,minutes:2,downtime:1,stopReason:"Gangguan mesin",shift:"Shift 3"});
  const capacityBefore=snapshot();
  await assert.rejects(post("produksi","production/process",{...invalid,version:1,reference:ref("OVER-CAP"),batchId:short.id,outputs:[{item:"CPO",qty:cpo},{item:"PK",qty:kernel}]}),/422.*kapasitas/);
  assert.deepEqual(snapshot(),capacityBefore);
 }
 await doc("produksi", "production/process", "PROSES", {
		version: 2,
		batchId: batch.id,
		inputs: [
			{ itemId: m.TBS, locationId: m.GD01, lot: ref("TBS"), qty: purchased },
		],
		outputs: [
			{ item: "CPO", qty: cpo },
			{ item: "PK", qty: kernel },
		],
	});
	const cost = { batchId: batch.id, overhead: "0" };
	await doc("produksi", "production/submit", "AJUKAN-HPP", cost);
	await doc("manajer", "production/approve", "SETUJUI-HPP", cost);
	const before = DB.db.prepare("SELECT count(*) n FROM pencatatan_transaksi").get().n;
	await post("akuntansi", "production/preview", { ...cost, date: day });
	assert.equal(
		DB.db.prepare("SELECT count(*) n FROM pencatatan_transaksi").get().n,
		before,
	);
	await doc("akuntansi", "production/finalize", "FINAL-HPP", cost);
	const customer = await doc("manajer", "sales/customers", "PELANGGAN", {
		name: extra ? "PT Lestari Hilir (Latihan)" : "PT Mitra Sawit (Demo)",
		limit: "10000000",
		destination: "Gudang pelanggan demo",
	});
	const bank =
		(await one(
			"SELECT id FROM kas_bank WHERE unit_code='PKS' AND code=?",
			[ref("BANK")],
		)) ??
		(await post("admin", "finance/banks", {
			code: ref("BANK"),
			name: extra ? "Bank latihan Lestari" : "Bank operasional demo Desember",
		}));
	if (extra) await seedPeople();
	for (const sale of [
		{
			item: "CPO",
			output: cpo,
			qty: extra ? "150" : "300",
			price: extra ? "16000" : "15000",
			cash: extra ? "1500000" : "4500000",
			control: "delivery",
		},
		{
			item: "PK",
			output: extra ? "30" : kernel,
			qty: extra ? "10" : "80",
			price: "7500",
			cash: "75000",
			control: "dispatch",
		},
	].sort((a, b) => (extra ? b.item.localeCompare(a.item) : 0))) {
		const { item, qty, price } = sale;
		const output = await one(
			"SELECT id FROM hasil_produksi WHERE batch_id=? AND item_id=?",
			[batch.id, m[item]],
		);
		const qc = await doc("qc", "production/qc", "QC-" + item, {
			outputId: output.id,
			decision: "release",
			qty: sale.output,
			grade: "A",
			locationId: m.GD01,
			parameter: "Mutu produk",
			result: "Lulus",
		});
		const contract = await doc("sales", "sales/contracts", "KONTRAK-" + item, {
			customerId: customer.id,
			itemId: m[item],
			agreement: ref("AGR-" + item),
			version: 1,
			price,
			taxRate:"11",
			grade: "A",
			control: sale.control,
			right: "unconditional",
			termDays: 10,
			deposit: "0",
			deliveryPlace: "Gudang pelanggan demo",
		});
		const so = await doc("sales", "sales/orders", "SO-" + item, {
			lines: [{ contractId: contract.id, qty: "1" }],
		});
		if (!extra && item === "PK") continue;
		const revised = await doc("sales", "sales/amend", "UBAH-" + item, {
			orderId: so.id,
			lineId: (
				await one("SELECT id FROM rincian_pesanan_penjualan WHERE order_id=?", [so.id])
			).id,
			qty,
		});
		await assert.rejects(
			doc("manajer", "sales/approve", "LAMA-" + item, { orderId: so.id }),
			/409/,
		);
		await doc("manajer", "sales/approve", "SETUJUI-" + item, {
			revision: revised.id,
			orderId: so.id,
		});
		const line = await one("SELECT id FROM rincian_pesanan_penjualan WHERE order_id=?", [
			so.id,
		]);
		const reservation = await doc("gudang", "sales/reserve", "RES-" + item, {
			lineId: line.id,
			lotId: qc.id,
			qty,
		});
		const ship = await doc("gudang", "sales/dispatch", "SJ-" + item, {
			reservationId: reservation.id,
			qty,
			vehicle: "Truk demo 02",
			evidence: ref("MUAT-" + item),
		});
		const delivered = await doc("gudang", "sales/delivery", "BAST-" + item, {
			shipmentId: ship.id,
			qty,
			disputed: "0",
			recipient: "Gudang Mitra Sawit",
			quality: "Sesuai",
			evidence: ref("TERIMA-" + item),
		});
		const invoice = await doc("finance", "sales/invoices", "FAKTUR-" + item, {
			lines: [
				{
					controlId: sale.control === "delivery" ? delivered.id : ship.id,
					qty,
				},
			],
		});
		const cash = await doc("treasury", "sales/receipts", "KAS-" + item, {
			bankId: bank.id,
			bankRef: ref("MUTASI-" + item),
			amount: sale.cash,
			type: "credit",
			customerId: customer.id,
			evidence: ref("BUKTI-" + item),
		});
		await doc("finance", "sales/allocate", "PELUNASAN-" + item, {
			fundId: cash.id,
			invoiceId: invoice.id,
			amount: sale.cash,
		});
	}
	if (extra) {
		console.log("Latihan tambahan empat siklus selesai.", {
			batch: batch.id,
			bpb,
			bill,
		});
		return;
	}
}
await seed();
const n = DB.db.prepare("SELECT COUNT(*) n FROM jurnal").get().n;
assert.ok(n > 27);
await seed();
assert.equal(
	n,
	DB.db.prepare("SELECT COUNT(*) n FROM jurnal").get().n,
);
assert.equal(
	DB.db.prepare("select sum(debit-credit) n from jurnal_baris").get().n,
	0,
);
assert.equal(DB.db.prepare("pragma foreign_key_check").all().length, 0);
console.log("Flow checks passed", n);

await post("hrga", "profile", { displayName: "Latihan lokal" });
assert.equal(
	DB.db.prepare("select count(*) n from pengaturan_profil").get().n,
	1,
);
const run = DB.db
	.prepare("SELECT id,version FROM penggajian WHERE kind='regular'")
	.get();
const route = "payroll/runs/" + run.id + "/";
const demoId=role=>DB.db.prepare("SELECT id FROM pengguna WHERE email=?").get(role+"@andira.test").id;
const target=DB.db.prepare("SELECT l.id,l.employee_id,l.withholding,al.sequence,al.amount FROM rincian_penggajian l JOIN alokasi_biaya_tk al ON al.line_id=l.id WHERE l.run_id=? AND al.category='admin' ORDER BY l.id LIMIT 1").get(run.id);
async function rejectOwn(role,request){
 const previous=DB.db.prepare("SELECT user_id FROM karyawan WHERE id=?").get(target.employee_id).user_id;
 const link=DB.db.prepare("UPDATE karyawan SET user_id=? WHERE id=?");
 const prior=snapshot();
 link.run(demoId(role),target.employee_id);
 try{
  await assert.rejects(request,/403.*penerima gaji/);
  const tasks=(await post(role,"profile")).operations;
  assert(!tasks.some(t=>t.href==="?view=payroll&runId="+run.id || t.href.startsWith("?view=payroll&runId="+run.id+"#koreksi-")));
  assert.deepEqual(snapshot(),prior);
 }finally{link.run(previous,target.employee_id)}
}
await rejectOwn("hrd",()=>post("hrd",route+"calculate",{employeeId:target.employee_id},run.version));
await rejectOwn("finance",()=>post("finance",route+"verify",{note},run.version));
await post("finance",route+"verify",{note},run.version);
assert.equal((await one("SELECT verified_by FROM penggajian WHERE id=?",[run.id])).verified_by,demoId("finance"));
await rejectOwn("manajer",()=>post("manajer",route+"approve",{note},run.version+1));
// In the isolated test only, let the verifier also hold the approval permission.
async function withDualRole(request){
 DB.db.prepare("INSERT INTO hak_akses(role_code,permission) VALUES('finance','payroll.approve')").run();
 try{await assert.rejects(request,/403.*(Verifikator|independen)/)}
 finally{DB.db.exec("DELETE FROM hak_akses WHERE role_code='finance' AND permission='payroll.approve'")}
}
await withDualRole(()=>post("finance",route+"approve",{note},run.version+1));
DB.db.prepare("UPDATE penggajian SET verified_by=NULL WHERE id=?").run(run.id);
await assert.rejects(post("manajer",route+"approve",{note},run.version+1),/409.*Verifikasi lama/);
DB.db.prepare("UPDATE penggajian SET verified_by=? WHERE id=?").run(demoId("finance"),run.id);
await post("manajer", route + "approve", { note }, run.version + 1);
await rejectOwn("finance",()=>post("finance",route+"post",{},run.version+2,"GAJI"));
for (let i = 0; i < 2; i++)
	await post("finance", route + "post", {}, run.version + 2, "GAJI");
assert.equal(
	DB.db
		.prepare("select count(*) n from pencatatan_transaksi where payroll_id=?")
		.get(run.id).n,
	1,
);
assert.equal(
	DB.db
		.prepare(
			"select sum(original_amount) n from utang_piutang where kind='SALARY'",
		)
		.get().n,
	16150000,
);
assert.equal(
	DB.db.prepare("select sum(debit-credit) n from jurnal_baris").get().n,
	0,
);
const correction={lineId:target.id,sequence:target.sequence,reference:ref("KOR"),date:"2026-12-31",amount:String(target.amount+10000),withholding:String(target.withholding),note};
await rejectOwn("hrd",()=>post("hrd",route+"corrections",correction));
const corr=(await post("hrd",route+"corrections",correction)).id;
const correct=(role,action)=>post(role,"payroll/corrections/"+corr+"/"+action,{});
await rejectOwn("finance",()=>correct("finance","verify"));
await correct("finance","verify");
await rejectOwn("manajer",()=>correct("manajer","approve"));
await withDualRole(()=>correct("finance","approve"));
await correct("manajer","approve");
await rejectOwn("finance",()=>correct("finance","post"));
const banks=DB.db.prepare("SELECT * FROM kas_bank ORDER BY id").all();
await correct("finance","post");
const after=snapshot();
await correct("finance","post");
assert.deepEqual(snapshot(),after);
assert.deepEqual(DB.db.prepare("SELECT * FROM kas_bank ORDER BY id").all(),banks);
assert.equal((await one("SELECT COUNT(*) n FROM pencatatan_transaksi WHERE correction_id=?",[corr])).n,1);
assert.equal((await one("SELECT SUM(outstanding_amount) n FROM utang_piutang WHERE kind='SALARY'")).n,16160000);
assert.equal((await one("SELECT sum(debit-credit) n FROM jurnal_baris")).n,0);
assert.equal(DB.db.prepare("pragma foreign_key_check").all().length,0);
console.log("SoD payroll dan koreksi, penolakan gaji sendiri, posting tunggal, saldo dan jurnal OK.");

// Close a month after submission to reproduce a legacy contract in the demo.
const employeeId = Number(
	DB.db
		.prepare(
			"INSERT INTO karyawan(unit_code,number,name) VALUES('PKS','TEST-DATES','Uji Tanggal')",
		)
		.run().lastInsertRowid,
);
const draft = {
	day: "2027-01-10",
	reference: "TEST-DATES",
	employeeId,
	title: "Operator",
	grade: "G1",
	contractType: "PKWT",
	centerId: (
		await one(
			"SELECT id FROM data_induk WHERE code='OPS' AND kind='cost_center' AND unit_code='PKS'",
		)
	).id,
	salary: "4800000",
	end: "2027-01-31",
};
const trial = await post("hrga", "support/contract", {
	...draft,
	reference: "EDIT-01",
});
const pathEdit = "support/records/" + trial.id + "/amend";
const edit = {
	...draft,
	version: 1,
	actionNote: "Koreksi jabatan",
	title: "Operator II",
};
await assert.rejects(post("hrd", pathEdit, edit), /403/);
await post("hrga", pathEdit, edit);
await assert.rejects(post("hrga", pathEdit, edit), /409/);
assert.equal(
	(await one("SELECT title FROM dokumen_sdm WHERE id=?", [trial.id])).title,
	edit.title,
);
const withdrawn = await post("hrga", pathEdit.replace("amend", "withdraw"), {
	...edit,
	version: 2,
});
assert.equal(withdrawn.state, "Dibatalkan");
await assert.rejects(post("hrga", pathEdit, { ...edit, version: 3 }), /409/);
const pending = await post("hrga", "support/contract", draft);
DB.db.exec(
	"INSERT INTO batas_presensi(unit_code,month_key,closed_at,closed_by) VALUES('PKS','2027-01',CURRENT_TIMESTAMP,5)",
);
const pathDates = "support/records/" + pending.id + "/";
const actionDates = {
	day: draft.day,
	actionNote: "Revisi sesuai dokumen",
	version: 1,
};
await assert.rejects(
	post("hrd", pathDates + "approve", { ...actionDates, day: "2026-12-09" }),
	/10\/01\/2027/,
);
const revise = {
	...actionDates,
	effectiveDate: "2027-02-01",
	end: "2027-12-31",
};
await assert.rejects(
	post("hrga", "support/contract", { ...draft, reference: "TEST-BLOCK" }),
	/sudah ditutup/,
);
await assert.rejects(
	post("hrd", pathDates + "approve", actionDates),
	/sudah ditutup/,
);
await assert.rejects(post("hrd", pathDates + "reviseDates", revise), /403/);
await assert.rejects(
	post("hrga", pathDates + "reviseDates", { ...revise, end: "2027-01-31" }),
	/HRGA perlu mengisi Berlaku sampai/,
);
await post("hrga", pathDates + "reviseDates", revise);
await assert.rejects(
	post("hrd", pathDates + "approve", actionDates),
	/Dokumen sudah berubah/,
);
await post("hrd", pathDates + "approve", {
	...actionDates,
	version: 2,
	day: revise.effectiveDate,
});
await assert.rejects(
	post("hrga", pathDates + "reviseDates", { ...revise, version: 3 }),
	/409/,
);
const placed = await pool.query(
	"SELECT starts,ends FROM penempatan_karyawan WHERE employee_id=?",
	[employeeId],
);
assert.equal(placed.length, 1);
assert.equal(placed[0].starts, revise.effectiveDate);
assert.equal(placed[0].ends, revise.end);
assert.equal(
	(await one("SELECT reference FROM dokumen_sdm WHERE id=?", [pending.id]))
		.reference,
	draft.reference,
);
assert.equal(
	(
		await one("SELECT COUNT(*) n FROM riwayat_sdm WHERE record_id=?", [
			pending.id,
		])
	).n,
	3,
);
console.log("Contract revision OK");

// An identity linked after a payroll run must not be able to pay itself
// through a salary voucher, even if the voucher is already pending.
const salaryAccount={kind:"SALARY",employeeId:target.employee_id,destination:"DEMO-0040112233"};
const addDest=()=>post("treasury","finance/destinations",salaryAccount);
await rejectOwn("treasury",addDest);
const recipientBank=await addDest();
const financeReport=await post("finance","finance");
const salaryItem=financeReport.liabilities.find(x=>x.kind==="SALARY" && x.employee_id===target.employee_id && x.payroll_id===run.id);
assert(salaryItem);
const payingBank=financeReport.banks.find(b=>Number(b.available)>10000);
assert(payingBank);
const draftVoucher=()=>post("finance","finance/payment-vouchers",{
 reference:ref("GAJI-UJI"),bankId:payingBank.id,
 lines:[{itemId:salaryItem.id,destinationId:recipientBank.id,amount:"10000"}]});
await rejectOwn("finance",draftVoucher);
const voucher=await draftVoucher();
const signVoucher=()=>post("manajer","finance/payment-vouchers/"+voucher.id+"/approve",{note},voucher.version);
await rejectOwn("manajer",async()=>{
 const inbox=await post("manajer","profile");
 assert(!inbox.operations.some(t=>t.href==="?view=finance&voucherId="+voucher.id));
 const report=await post("manajer","finance");
 assert.equal(report.vouchers.find(v=>v.id===voucher.id).is_self,1);
 return signVoucher();
});
const approved=await signVoucher();
const lineKey=DB.db.prepare("SELECT id FROM rincian_voucher_pembayaran WHERE voucher_id=?").get(voucher.id).id;
const execute=()=>post("finance","finance/payment-voucher-lines/"+lineKey+"/execute",{},approved.version,"VOU-MANDIRI");
await rejectOwn("finance",execute);
const attempt=await execute();
const reserved=snapshot();
await execute();
assert.deepEqual(snapshot(),reserved);
const failedAttempt=()=>post("treasury","finance/payment-attempts/"+attempt.attemptId+"/reconcile",{outcome:"failed",evidence:"Bukti transfer gagal"});
await rejectOwn("treasury",failedAttempt);
await failedAttempt();
assert.deepEqual(DB.db.prepare("SELECT * FROM kas_bank ORDER BY id").all(),banks);
assert.equal(DB.db.prepare("pragma foreign_key_check").all().length,0);
console.log("Pemisahan rekening, voucher, transfer, rekonsiliasi gaji dan pengulangan transaksi OK.");
console.log("Replays",retries)