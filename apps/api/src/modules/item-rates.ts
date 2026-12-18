import { audit, fail, id, type Actor } from "../core/foundation.ts";
import { cents, decimal, type DB, type Input } from "./purchase/common.ts";
type Purpose="buy"|"sell";
export async function currentRate(db:DB,unit:string,item:number,purpose:Purpose){
 const [rate]=await db.query("SELECT id,price FROM item_rates WHERE unit_code=? AND item_id=? AND purpose=? ORDER BY id DESC LIMIT 1 LOCK IN SHARE MODE",[unit,item,purpose]);
 return rate as {id:number;price:string}|undefined;
}
export async function mastersWithRates(db:DB,a:Actor){
 const records=await db.query("SELECT id,kind,code,name,uom,active,version FROM master_records WHERE unit_code=? ORDER BY kind,code",[a.unit]);
 const access:Purpose[]=[];
 const can=(p:string)=>a.permissions.includes(p);
 if(can("master")||can("sales.write"))access.push("sell");
 if(can("master")||can("write")||can("buy")||can("post")||can("approve"))access.push("buy");
 if(!access.length)return records;
 const rows=await db.query(`SELECT r.id,r.item_id,r.purpose,r.price FROM item_rates r
 JOIN (SELECT item_id,purpose,MAX(id) id FROM item_rates WHERE unit_code=? AND purpose IN (?) GROUP BY item_id,purpose) v ON r.id=v.id`,[a.unit,access]);
 const byId=new Map<number,Record<string,unknown>>();
 for(const r of records)if(r.kind==="item")byId.set(r.id,r);
 for(const r of rows){
 const target=byId.get(r.item_id);
 if(target){target[r.purpose+"Price"]=r.price;target[r.purpose+"RateId"]=r.id;}
 }
 return records;
}
export async function setRate(db:DB,a:Actor,item:number,b:Input){
 const purpose=b.purpose;
 if(purpose!=="sell"&&purpose!=="buy")fail(422,"Pilih harga jual per kg atau harga acuan pembelian.");
 const [m]=await db.query("SELECT code,uom FROM master_records WHERE id=? AND unit_code=? AND kind='item' AND active=1 FOR UPDATE",[item,a.unit]);
 if(!m)fail(422,"Admin perlu memilih barang aktif di unit yang sama.");
 if(purpose==="sell"&&(!["CPO","PK"].includes(m.code)||String(m.uom).toUpperCase()!=="KG"))fail(422,"Harga jual per kg hanya tersedia untuk CPO atau PK bersatuan kilogram.");
 const price=decimal(cents(b.price));
 if(cents(price)>99999999999999n)fail(422,"Periksa harga satuan. Batas untuk satu satuan barang adalah Rp999.999.999.999,99.");
 const previous=await currentRate(db,a.unit,item,purpose);
 if(previous&&cents(previous.price)===cents(price))return {id:previous.id,price:previous.price};
 if((previous?.id??0)!==(Number(b.previousId)===0?0:id(b.previousId)))fail(409,"Harga sudah berubah. Muat ulang Master data, periksa harga terbaru dan isi ulang bila diperlukan.");
 const {insertId}=await db.query("INSERT INTO item_rates(unit_code,item_id,purpose,price,created_by) VALUES(?,?,?,?,?)",[a.unit,item,purpose,price,a.id]);
 await audit(db,a,"master.rate",JSON.stringify({item,code:m.code,purpose,price,previous:previous?.price??null}));
 return {id:Number(insertId),price};
}
