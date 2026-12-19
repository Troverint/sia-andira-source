// Exercise the full amount boundary on a fresh in-memory D1 database.
import worker from "./dist/server/index.js";
import { database } from "./mock-d1.mjs";
import assert from "node:assert/strict";
import {mock} from "node:test";
mock.timers.enable({apis:["Date"],now:Date.parse("2026-12-13T02:00:00Z")});
const DB = database(),
	origin = "https://demo.invalid";
const cookies = new Map();
const day = "2026-12-13";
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
	if (token) headers["idempotency-key"] = "TEST-2612-"+token;
	const r = await worker.fetch(
		new Request(origin + "/api/v1/" + path, {
			method: payload===undefined?"GET":"POST",
 headers,
 body:JSON.stringify(payload),
		}),
		{ DB },
	);
	const reply = await r.json();
	if (r.status !== 200)
		throw Error(path + " (" + r.status + ") " + reply.message);
	return reply;
}

const pick = (sql) => DB.db.prepare(sql).get();
const doc = (role,path,tag,fields) => post(role,path,{reference:"CROSS-"+tag,date:day,note:"Uji batas transaksi",...fields});
await post("admin","masters");
const rate={purpose:"sell",price:"15000",previousId:pick("SELECT max(id) id FROM harga_item WHERE item_id=5 AND purpose='sell'").id};
await assert.rejects(post("sales","masters/5/rates",rate),/403/);
const {id:rateId}=await post("admin","masters/5/rates",rate);
await assert.rejects(post("admin","masters/5/rates",{...rate,price:"16000"}),/409/);
const contract={customerId:20,itemId:5,rateId,price:"15000",grade:"A",control:"delivery",right:"unconditional",termDays:10,depositPercent:"30"};
for(const invalid of [{price:"1"},{taxRate:"-1"},{taxRate:"100.01"},{taxRate:"11.001"},{date:"2026-11-12"},{deposit:"500"},{depositPercent:"-1"}]){
 await assert.rejects(doc("sales","sales/contracts","BAD",{...contract,...invalid}),/422|409/);
}
const sale=await doc("sales","sales/contracts","KON",contract);
const taxSnapshot=()=>pick("SELECT tax_bps b FROM kontrak_penjualan WHERE id="+Number(sale.id)).b;
assert.equal(taxSnapshot(),1100);
for(const [i,rate] of ["0","12.34","15","100",12,""].entries()){
 await assert.rejects(doc("sales","sales/contracts","TAX-BAD-"+i,{...contract,taxRate:rate}),/422.*11%/);
}
const prior=await doc("sales","sales/contracts","OLD",{...contract,taxRate:"11.00"});
// Model a historical contract in the isolated test database.
DB.db.prepare("UPDATE kontrak_penjualan SET tax_bps=1500 WHERE id=?").run(prior.id);
const revision={...contract,agreement:"CROSS-OLD",previousContractId:prior.id,version:2};
await assert.rejects(doc("sales","sales/contracts","OLD-RATE",{...revision,taxRate:"15"}),/422.*11%/);
const revised=await doc("sales","sales/contracts","NEW",revision);
const storedRate=id=>pick("SELECT tax_bps b FROM kontrak_penjualan WHERE id="+Number(id)).b;
assert.equal(storedRate(prior.id),1500);
assert.equal(storedRate(revised.id),1100);
assert.equal(taxSnapshot(),1100);
DB.db.exec("INSERT INTO periode_akuntansi(month_key,closed) VALUES('2026-11',1)");
await assert.rejects(doc("sales","sales/contracts","CLOSED",{...contract,date:"2026-11-30"}),/409/);
assert.deepEqual((await post("sales","sales")).openMonths.map(m=>m.month_key),["2026-12"]);
const {id:orderId}=await doc("sales","sales/orders","SO",{lines:[{contractId:sale.id,qty:"10"}]});
await doc("manajer","sales/approve","APP",{orderId});
const lineId=pick("SELECT id FROM rincian_pesanan_penjualan WHERE order_id="+Number(orderId)).id;
// Isolated mock only: simulate demand five kilograms above free QC stock.
const free=(await post("sales","sales")).lots.filter(l=>l.item==="CPO"&&l.grade==="A").reduce((n,l)=>n+Number(l.free),0);
DB.db.prepare("UPDATE rincian_pesanan_penjualan SET qty=? WHERE id=?").run(free+5,lineId);
const gap=(await post("produksi","production")).shortages.find(r=>r.item==="CPO"&&r.grade==="A");
assert.equal(gap?.gap,5);
DB.db.prepare("UPDATE rincian_pesanan_penjualan SET qty=10 WHERE id=?").run(lineId);
const reserve=await doc("gudang","sales/reserve","RES",{lineId,lotId:5,qty:"10"});
const send=()=>doc("gudang","sales/dispatch","SJ",{reservationId:reserve.id,qty:"10",vehicle:"B 8799 AX",evidence:"Bukti kirim CPO"});
const bankId=pick("SELECT id FROM kas_bank WHERE unit_code='PKS' ORDER BY id LIMIT 1").id;
const pay=(tag,amount)=>doc("treasury","sales/receipts",tag,{amount,customerId:20,orderId,type:"deposit",bankId,bankRef:"MUTASI-"+tag,evidence:"Bukti bank "+tag});
const snapshot=()=>["dana_pelanggan","mutasi_bank","mutasi_persediaan","jurnal","jurnal_baris","surat_jalan"].map(t=>pick("SELECT count(*) n FROM "+t).n);
const blocked=async()=>{const x=snapshot();await assert.rejects(send(),/uang muka/i);assert.deepEqual(snapshot(),x)};
await blocked();
const first=await pay("B1","49949");
let before=snapshot();
await pay("B1","49949");
assert.deepEqual(snapshot(),before);
await blocked();
const remainder=await pay("B2","1");
const dated=await post("gudang","sales");
assert.equal(dated.funds.length,0);
assert.equal(dated.depositsByDay.find(x=>x.order_id===orderId && x.day===day)?.deposit_paid,"49950.00");
assert.ok(dated.lots.concat(dated.scheduledLots).every(row=>/^\d{4}-\d{2}-\d{2}$/.test(row.release_day)));
const shipment=await send();
before=snapshot();
await send();
assert.deepEqual(snapshot(),before);
const delivery=await doc("gudang","sales/delivery","BAST",{shipmentId:shipment.id,qty:"10",disputed:"0",recipient:"Penerima uji",quality:"Sesuai",evidence:"BAST uji DP"});
const invoice=()=>doc("finance","sales/invoices","INV",{lines:[{controlId:delivery.id,qty:"10"}]});
const inv=await invoice();
before=snapshot();await invoice();assert.deepEqual(snapshot(),before);
const amounts=pick("SELECT sum(net) net,sum(tax) tax,count(*) n FROM rincian_faktur_penjualan WHERE invoice_id="+Number(inv.id));
assert.deepEqual([amounts.net,amounts.tax,amounts.n],[150000,16500,1]);
const allocate=(tag,fund,amount)=>doc("finance","sales/allocate",tag,{invoiceId:inv.id,fundId:fund.id,amount});
await allocate("AL1",first,"49949");
await allocate("AL2",remainder,"1");
const paidTotal=()=>pick("SELECT sum(amount) v FROM alokasi_pembayaran WHERE invoice_id="+Number(inv.id)+" AND reversed_by IS NULL").v;
assert.equal(paidTotal(),49950);
const rest=await doc("treasury","sales/receipts","B3",{amount:"116550",customerId:20,type:"credit",bankId,bankRef:"MUTASI-CROSS-3",evidence:"Bukti pelunasan"});
await allocate("AL3",rest,"116550");
before=snapshot();await allocate("AL3",rest,"116550");assert.deepEqual(snapshot(),before);
assert.equal(paidTotal(),166500);
const ticket={ticket:"WEIGH-CROSS",source:"internal",gross:"3550",tare:"550",unripe:"20",otherDeduction:"15",time:"08:00",origin:"Kebun sendiri",vehicle:"Truk 03",driver:"Supir demo",bunches:100,decision:"accept"};
const weigh=fields=>doc("qc","purchase/inspections","TICKET",{...ticket,...fields});
await assert.rejects(weigh({unripe:"2990"}),/422/);
await weigh({});
assert.equal(pick("SELECT net_qty-deduction accepted FROM pemeriksaan_penerimaan WHERE ticket='WEIGH-CROSS'").accepted,2965);
const centerId=pick("SELECT id FROM data_induk WHERE unit_code='PKS' AND code='OPS'").id;
const batch=fields=>doc("produksi","production/batches","OLAH",{centerId,shift:"Shift 1",minutes:480,downtime:30,...fields});
for(const b of [{},{downtime:480},{downtime:-1},...["Pagi","Shift 4","Malam",""].map(shift=>({shift,downtime:0}))])await assert.rejects(batch(b),/422/);
const created=await batch({stopReason:"Perawatan terjadwal"});
assert.equal(pick("SELECT shift_minutes-downtime minutes FROM batch_produksi WHERE id="+Number(created.id)).minutes,450);
const revise=(version,shift)=>post("produksi","production/revise",{batchId:created.id,version,shift,minutes:480,downtime:0});
await assert.rejects(revise(1,"Pagi"),/422/);
await revise(1,"Shift 2");
await revise(2,"Shift 3");
assert.equal(pick("SELECT shift_name s FROM batch_produksi WHERE id="+Number(created.id)).s,"Shift 3");
assert.ok((await post("produksi","production")).batches.every(b=>/^Shift [123]$/.test(b.shift_name)));
console.log("Pajak tetap 11%, revisi dan tarif historis, periode, uang muka, penyelesaian, replay, timbang dan tiga shift OK");
