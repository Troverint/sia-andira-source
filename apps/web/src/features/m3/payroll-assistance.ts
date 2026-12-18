import {fixed,units} from "../../app/fixed";
import {money,type CellRow as Row} from "../../app/workspace-api";
import type {Field} from "./Operations";
type Details = {components?:Row[],lines:Row[],allocations:Row[]};
const shown=(name:string,label:string,n:bigint):Field=>({name,label,derived:true,initial:fixed(n),display:money(fixed(n))});
export function payrollFields(fields:Field[],draft:Record<string,string>,details:Details|undefined,regular:boolean,batches:Row[]):Field[]{
 const rows=details?.components??[];
 const id=draft.employeeId;
 const employee={...fields[0],options:fields[0].options?.filter(([key])=>rows.some(r=>String(r.employee_id)===key)),emptyHelp:"HRGA perlu memeriksa penempatan dan HRD perlu memeriksa presensi di periode ini."};
 const matching=rows.filter(p=>String(p.employee_id)===id);
 const p=matching[0];
 if(!p)return [employee];
 if(matching.length>1&&regular)return [employee,{name:"segments",label:"Perubahan penempatan",derived:true,initial:"Perlu perhitungan per segmen"}];
 const previous=details?.lines.find(l=>l.employee_id===p.employee_id);
 const costs=previous?details?.allocations.filter(r=>r.line_id===previous.id)??[]:[];
 const batch=costs.find(c=>c.category==="batch");
 // Do not collapse more than one cost centre or production batch into a single form.
 if(new Set(costs.map(c=>c.center_id)).size>1||new Set(costs.map(c=>c.category)).size!==costs.length)
 return [employee,{name:"complex",label:"Rincian alokasi",derived:true,initial:"Beberapa pusat biaya atau batch"}];
 const initial:Record<string,string>={
 centerId:String(costs[0]?.center_id??p.center_id),
 allocationMode:costs.length===1?String(costs[0].category):"split",
 batch:"0",admin:"0",overhead:"0",batchId:String(batch?.batch_id??""),hours:String(batch?.hours??0),
 allowance:String(previous?.allowance??0),withholding:String(previous?.withholding??0),thrAmount:String(previous?.base_pay??""),
 };
 for(const c of costs)initial[String(c.category)]=String(c.amount);
 const v={...initial,...draft};
 const base=regular?units(p.salary):units(v.thrAmount);
 const gross=base+units(v.allowance)+(regular?units(p.lembur)-units(p.unpaid):0n);
 const category=v.allocationMode;
 const remaining=gross-units(v.batch)-units(v.overhead)-units(v.admin);
 const result=fields.slice(1).flatMap((config):Field[]=>{
 const name=config.name;
 const f={...config,depends:id,initial:initial[name]??config.initial};
 if(name==="centerId")return [
 ...(regular?[shown("baseSalary","Gaji pokok (Rp)",base),shown("overtimePay","Lembur (Rp)",units(p.lembur)),shown("unpaidLeave","Cuti tanpa upah (Rp)",units(p.unpaid))]:[]),
 shown("grossPreview","Gaji bruto (Rp)",gross),shown("netPreview","Gaji bersih (Rp)",gross-units(v.withholding)),f];
 if(["batch","overhead","admin"].includes(name)&&category!=="split")return category===name?[shown(name,f.label,gross)]:[];
 if(["batchId","hours"].includes(name)&&!["split","batch"].includes(category))return [];
 if(name==="batchId"){
 const center=v.centerId;
 const eligible=f.options?.filter(([key])=>batches.some(b=>String(b.id)===key&&String(b.center_id)===center));
 return [{...f,optional:category!=="batch"&&!units(v.batch),depends:id+"-"+center,initial:eligible?.some(([key])=>key===initial.batchId)?initial.batchId:"",options:eligible,emptyHelp:"Tidak ada batch untuk pusat biaya dan bulan ini. HRD perlu memeriksa Batch tenaga kerja. Kosongkan jika tidak membebankan biaya ke batch."}];
 }
 if(name==="admin")return [{...f,min:0,step:"0.01"},{...shown("remaining","Sisa yang perlu dialokasikan (Rp)",remaining),help:"Bagikan gaji bruto sampai sisanya nol."}];
 if(f.type==="number")return [{...f,min:0,step:name==="hours"?"0.001":"0.01"}];
 return [f];
 });
 return [{...employee,help:previous?"Rincian terakhir sudah dimuat. Periksa sebelum menyimpan revisi.":"Gaji dan presensi mengikuti periode yang dipilih."},...result];
}
export function payrollWarning(v:Record<string,string>){
 if(v.segments)return "HRD perlu memeriksa beberapa penempatan pada bulan ini.";
 if(v.complex)return "Periksa rincian alokasi bersama HRD. Formulir ini hanya memuat satu pusat biaya dan satu batch per karyawan.";
 if(!v.employeeId)return "";
 if(units(v.netPreview)<=0n)return "Periksa tunjangan dan potongan. Gaji bersih harus lebih dari nol.";
 if(units(v.batch)>0n&&units(v.hours,3)<=0n)return "Isi jam kerja untuk pembebanan ke batch.";
 if(v.remaining!==undefined&&units(v.remaining)!==0n)return (units(v.remaining)>0n?"Alokasi kurang "+money(v.remaining):"Alokasi berlebih "+money(fixed(-units(v.remaining))))+". HRD perlu menyesuaikan pembebanan sampai sama dengan gaji bruto.";;
 return "";
}