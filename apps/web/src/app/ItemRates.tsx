import {useState} from "react";
import {api, money, type Master} from "./workspace-api";
import {RupiahInput} from "./RupiahInput";
import {Choice} from "./Choice";
import {units} from "./fixed";
import {unitLabel} from "../features/purchase/assistance";

export function ItemRates({masters,run}:{masters:Master[];run:(task:()=>Promise<void>,success?:string)=>void}){
 const [purpose,changePurpose]=useState<"buy"|"sell">("sell");
 const [itemId,chooseItem]=useState("");
 const [draft,setDraft]=useState("");
 const items=masters.filter(m=>m.kind==="item"&&m.active&&(purpose==="buy"||(["CPO","PK"].includes(m.code)&&m.uom==="KG")));
 const item=items.find(m=>String(m.id)===itemId);
 const value=(m:Master)=>purpose==="sell"?m.sellPrice:m.buyPrice;
 const previous=item&&(purpose==="sell"?item.sellRateId:item.buyRateId);
 const unit=(m:Master)=>unitLabel(m.uom,masters);
 function select(id:string){chooseItem(id);setDraft("");}
 return <section id="harga-barang" className="item-rates">
 <h2>Harga jual dan pembelian</h2>
 <p>Harga baru berlaku untuk dokumen berikutnya di unit ini. Kontrak dan pesanan yang tersimpan tetap memakai harga sebelumnya.</p>
 <form onSubmit={e=>{
 e.preventDefault();
 if(!item||!draft||units(draft)<=0n||units(draft)===units(value(item)))return;
 run(async()=>{await api("masters/"+item.id+"/rates","POST",{purpose,price:draft,previousId:previous??0}); select("")}, "Harga "+item.code+" tersimpan. "+(purpose==="sell"?"Sales bisa membuat kontrak baru.":"Gudang bisa membuat permintaan pembelian."));
 }}>
 <div className="fields">
 <div className="purchase-field"><label htmlFor="price-scope">Jenis harga</label><select id="price-scope" value={purpose} onChange={e=>{changePurpose(e.target.value as "sell"|"buy");select("")}}>
 <option value="sell">Harga jual per kg · Pendapatan</option><option value="buy">Acuan harga beli · Pengeluaran</option></select></div>
 <div className="purchase-field"><label htmlFor="price-item">Barang dan harga saat ini</label><Choice name="itemId" id="price-item" required value={itemId} onChange={e=>select(e.target.value)} placeholder="Pilih barang…" emptyHelp="Aktifkan barang dan satuannya di Master data." options={items.map(m=>[String(m.id),m.code+" · "+m.name+" · "+(value(m)?money(value(m)!)+"/"+unit(m):"Belum ada harga")])}/></div>
 {item&&<>
 <div className="purchase-field"><label htmlFor="new-rate">Harga baru per {unit(item)} (Rp)</label><RupiahInput id="new-rate" key={itemId+purpose} name="price" min={0.01} required onAmount={setDraft}/></div>
 <div className="andira-calc"><div className="calc-values"><div><span>Harga lama</span><strong>{value(item)?money(value(item)!):"Belum diatur"}</strong></div><div><span>Harga baru per {unit(item)}</span><strong>{draft?money(draft):"Isi harga baru"}</strong></div></div>
 <small>{purpose==="sell"?"Harga sebelum pajak sesuai kontrak. Sales tidak perlu mengetik ulang harga.":"Harga acuan per satuan. Pengadaan tetap mencocokkan penawaran asli pemasok."}</small>
 {draft&&units(draft)===units(value(item))&&<small role="status">Harga sama dengan harga yang berlaku.</small>}
 </div>
 </>}
 </div>
 <button type="submit" disabled={!item||!draft||units(draft)<=0n||units(draft)===units(item&&value(item))}>Simpan harga</button>
 </form></section>
}
