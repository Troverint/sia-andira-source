import {audit,fail,str,type Actor} from "../../core/foundation.ts";
import {cents,decimal,type DB,type Input} from "../purchase/common.ts";

// Simulation defaults only. Per-unit overrides leave existing documents unchanged.
const defaults:[string,string,number][]=[
 ["Buruh kebun","G1",3500000],["Operator","G2",5000000],["Operator pemurnian (latihan)","G2",5000000],
 ["Staf gudang latihan","G2",5000000],["Staf administrasi","G3",5500000],["Mandor","G4",6500000],
 ["Supervisor","G5",8000000],["Manajer","G6",12000000],["General Manager","G7",20000000]
];
const key=(s:string)=>s.normalize("NFKC").trim().replace(/\s+/g," ").toLowerCase();
export async function positions(db:DB,unit:string){
 const list=new Map(defaults.map(([title,grade,amount])=>[key(title),{title,grade,salary:amount.toFixed(2),id:0}]));
 const rows=await db.query("SELECT id,title,grade,salary FROM tarif_jabatan WHERE unit_code=? ORDER BY id",[unit]);
 for(const row of rows)list.set(key(row.title),row);
 return [...list.values()];
}
export async function setPosition(db:DB,a:Actor,b:Input){
 const title=str(b.title,100).trim().replace(/\s+/g," "), grade=str(b.grade,30),salary=decimal(cents(b.salary));
 if(!title||!/^G[1-7]$/.test(grade)||cents(salary)>99999999999999n)fail(422,"Periksa jabatan, golongan dan gaji bulanan.");
 await db.query("SELECT code FROM unit_kerja WHERE code=? FOR UPDATE",[a.unit]);
 const old=(await positions(db,a.unit)).find(j=>key(j.title)===key(title));
 if(old&&old.grade===grade&&cents(old.salary)===cents(salary))return old;
 if((old?.id??-1)!==b.previousId)fail(409,"Jabatan sudah ada atau berubah. Muat ulang daftar dan pilih jabatan yang akan diperbarui.");
 const {insertId}=await db.query("INSERT INTO tarif_jabatan(unit_code,title,grade,salary,created_by) VALUES(?,?,?,?,?)",[a.unit,old?.title??title,grade,salary,a.id]);
 await audit(db,a,"master.position",JSON.stringify({id:Number(insertId),previous:old?.id}));
 return {id:Number(insertId)};
}
export async function verifyPosition(db:DB,unit:string,data:Input){
 const job=(await positions(db,unit)).find(j=>j.title===data.title);
 if(!job||job.grade!==data.grade||cents(job.salary)!==cents(data.salary))
 fail(409,"Jabatan, golongan atau gaji tidak sesuai. HRD perlu memuat ulang dan memilih jabatan. Jika belum tersedia, minta Admin membuka Master data → Jabatan dan gaji di unit yang sama.");
}
