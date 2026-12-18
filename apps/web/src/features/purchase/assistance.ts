import type {Master,CellRow} from "../../app/workspace-api";
import {money,decimal} from "../../app/workspace-api";
import {units, fixed} from "../../app/fixed";
export function unitLabel(raw:unknown,masters:Master[]){
 const code=String(raw??"").toUpperCase();
 const names:Record<string,string>={KG:"kg (kilogram)",L:"liter (L)",PCS:"buah (pcs)",TON:"ton",M:"meter (m)",SET:"set"};
 return names[code]??(masters.find(m=>m.kind==="uom"&&m.code===code)?.name||code||"satuan");
}
export const purchaseTotal=(quantity:unknown,price:unknown,tax?:unknown)=>(units(quantity,3)*units(price)+500n)/1000n+units(tax);
export const unitText=(qty:unknown,unit:string)=>decimal(String(qty))+" "+unit;
export const lineValue=(l:CellRow)=>money(fixed(purchaseTotal(l.qty,l.price,l.tax)));
export const remainder=(kind:string)=>kind==="PO"?"Belum diterima":kind==="PR"?"Belum dipesan":"Belum masuk PO";
export function remainingHelp(kind:string){
 if(kind==="PO")return "Belum diterima = jumlah pesanan − yang sudah diterima − yang masih ditahan. Barang yang ditolak dapat dikirim ulang. Hanya penerimaan yang sudah diposting yang dihitung.";
 if(kind==="PR")return "Belum dipesan = jumlah permintaan − jumlah yang sudah masuk pesanan pembelian yang disetujui.";
 return "Belum masuk PO = jumlah penawaran − jumlah yang sudah dipesan dari penawaran ini. Batas pemesanan juga mengikuti sisa permintaan awal.";
}
export const stages:Record<string,[string,string,string]>={
 BUD:["Admin · Anggaran pembelian","Pilih pusat biaya, bulan, dan plafon.","Gudang dapat memilih anggaran ini saat meminta barang."],
 PR:["Gudang · Permintaan pembelian","Pilih anggaran, barang dan kuantitas. Cek harga acuan Admin dan total.","Manajemen meninjau permintaan. Belum ada stok masuk."],
 RFQ:["Pengadaan · Permintaan penawaran","Pilih permintaan yang disetujui Manajemen.","Gunakan nomor permintaan penawaran saat mencatat balasan pemasok."],
 QUOTE:["Pengadaan · Penawaran pemasok","Pilih permintaan penawaran dan pemasok. Cocokkan harga dengan penawaran pemasok.","Penawaran tercatat. Pengadaan memilihnya untuk membuat pesanan pembelian."],
 PO:["Pengadaan · Pesanan pembelian","Pilih penawaran dan lokasi. Jumlah yang bisa dipesan mengikuti permintaan dan penawaran.","Manajemen menyetujui, lalu Pengadaan mencatat pengiriman pesanan ke pemasok."],
 INS:["QC · Timbang dan sortasi TBS","Timbang kendaraan, catat berat buah mentah serta potongan lain dalam kg.","Gudang memilih tiket yang diterima untuk mencatat penerimaan. Tiket ditolak tidak menambah stok."],
 BPB:["Gudang · Penerimaan barang","Pilih pesanan terkirim. Untuk TBS, cocokkan tiket QC dan berat bersih.","Periksa dokumen lalu pilih Konfirmasi posting untuk menambah stok sekali."],
 INV:["Akuntansi · Invoice pemasok","Pilih pemasok dan penerimaan yang sudah diposting. Cocokkan barang, harga dan pajak.","Manajemen menyetujui. Akuntansi memposting utang, lalu Finance membuat voucher."],
 RET:["Gudang · Retur pemasok","Pilih penerimaan dan jumlah yang dikembalikan. Jika sudah ditagih, pilih alokasi dan nota kredit.","Manajemen meninjau. Akuntansi memposting retur untuk menyesuaikan stok dan kewajiban."],
};
