import {fixed,units} from "../../app/fixed";
import {contractEnd,contractTypes} from "../../../../../shared/hr-workflows";
import type {Field,Derive,Option} from "../m3/Operations";
import {money} from "../../app/workspace-api";
export type Position={employeeId?:number;id?:number;title:string;grade?:string;salary:string;centerId?:number;source?:string;reference?:string};
export type Vacancy={id:number;title:string;state:string;reference:string;headcount?:number|null;filled?:number;grade?:string;salary?:string};
export type Lot={item_id:number;location_id:number;lot:string;qty:string};
export function capacity(job:Vacancy){
 return job.headcount==null?"Kuota lama belum ditentukan":Number(job.filled??0)+" dari "+job.headcount+" terisi";
}
export const available=(j:Vacancy)=>j.state==="Disetujui"&&(j.headcount==null||Number(j.filled??0)<Number(j.headcount));
export const prefixes:Record<string,string>={vacancy:"LWG",candidate:"LMR",contract:"KTR",course:"PLT",enrollment:"PST",bpjs:"BPJS",ppe:"APD",identity:"ID",medical:"MED",leave:"CUTI",safety:"K3",performance:"KPI",fieldwork:"KERJA",facility:"FAS"};
export const preset=(name:string,label:string,value:string,help?:string):Field=>({name,label,initial:value,derived:true,help});
const options=(name:string,label:string,items:Option[],initial?:string):Field=>({name,label,options:items,initial});

export function durationFields(type:string,start:string,months:string,originalEnd?:string):Field[]{
 if(type==="PKWTT")return [{...preset("end","Berlaku sampai","","Perjanjian kerja waktu tidak tertentu."),display:"Tanpa tanggal akhir"}];
 if(type!=="PKWT")return [];
 const duration:Field={help:"Perjanjian kerja waktu tertentu. Durasi awal 12 bulan dapat diubah.",name:"months",label:"Durasi (bulan)",type:"number",initial:"12",step:"1",min:1,depends:type};
 if(originalEnd) {
 const keep=options("termMode","Masa kontrak",[["keep","Pertahankan tanggal akhir"],["change","Hitung ulang berdasarkan durasi"]],"keep");
 return [keep,preset("end","Berlaku sampai",originalEnd)];
 }
 return [duration,{...preset("end","Berlaku sampai",contractEnd(start,Number(months)),"Dihitung dari tanggal mulai, termasuk hari pertama."),type:"date"}];
}

export function assist(args:{kind:string;positions?:Position[];terms:Position[];jobs:Position[];vacancies:Vacancy[];lots:Lot[];fixedType?:string;start?:string;oldEnd?:string;employeeId?:number;action?:string}):Derive{
 return (v,fields)=>{
 const {kind,terms,jobs,vacancies,lots}=args;
 if(kind==="ppe"){
 const valid=lots.filter(l=>String(l.item_id)===v.itemId);
 return fields.map(f=>f.name==="locationId"?{...f,depends:v.itemId,options:f.options?.filter(([id])=>valid.some(l=>String(l.location_id)===id)),emptyHelp:v.itemId?"Gudang perlu memastikan saldo APD sudah diposting.":"Pilih barang APD dahulu."}:f.name==="lot"?{...f,depends:v.itemId+"-"+v.locationId,options:valid.filter(l=>String(l.location_id)===v.locationId).map((l):Option=>[l.lot,l.lot+" · tersedia "+Number(l.qty)+" buah"]),emptyHelp:"Pilih barang dan gudang yang memiliki saldo APD."}:f)
 }
 if(kind==="vacancy" && (!args.action||["amend","resubmit"].includes(args.action))){
 const catalog=args.positions??[];
 const job=catalog.find(j=>j.title===v.title);
 const hint="Pilih jabatan dahulu";
 return fields.map(f=>{
 if(f.name==="title")return {...f,options:catalog.map((j):Option=>[j.title,j.title]),help:"Belum ada di daftar? Minta Admin membuka Master data → Jabatan dan gaji di unit ini."};
 if(f.name==="grade")return {...preset("grade","Golongan (grade)",job?.grade??""),display:job?.grade||hint};
 if(f.name==="salary")return {...preset("salary","Gaji per orang per bulan",job?.salary??""),display:job?money(job.salary):hint,help:job&&/^[1-9]\d*$/.test(v.headcount) && Number(v.headcount)<=2147483647?"Total gaji pokok per bulan untuk "+v.headcount+" orang · "+money(fixed(units(job.salary)*BigInt(v.headcount))):undefined};
 return f;
 })
 }
 if(kind==="candidate" && !args.action){
 const job=vacancies.find(j=>String(j.id)===v.parentId);
 return job?[...fields,preset("vacancyInfo","Posisi dan kuota",job.title,capacity(job)),preset("approvedPay","Gaji lowongan",money(String(job.salary)),job.grade?"Golongan "+job.grade:undefined)]:fields;
 }
 if(kind!=="contract")return fields;
 const who=String(args.employeeId??v.employeeId??"");
 const source=terms.find(t=>String(t.employeeId)===who);
 const linked=source??jobs.find(j=>String(j.id)===v.positionId&&v.employeeId===who);
 const revise=args.action==="reviseDates";
 const start=revise?v.effectiveDate:args.start??v.day;
 const type=args.fixedType??v.contractType;
 const keepexisting=args.oldEnd && v.termMode!=="change"?args.oldEnd:undefined;
 return fields.flatMap((f):Field[]=>{
 if(f.name==="title"){
  if(!who&&!args.action)return [];
  if(args.action && !source)return [{...f,derived:true}];
  const picker=options("positionId","Jabatan untuk karyawan tanpa penempatan",jobs.map(j=>[String(j.id),j.title+" · "+money(j.salary)+" · "+j.reference]));
  picker.depends=who;picker.emptyHelp="HRD perlu mengajukan lowongan dan Manajemen menyetujuinya.";
  return [...(!source&&who?[picker]:[]),preset(f.name,f.label,linked?.title??"",linked?"Sumber · "+(linked.source??linked.reference):"Pilih karyawan dan sumber penempatan.")];
 }
 if(!who&&!args.action&&["grade","salary"].includes(f.name))return [];
 if(f.name==="salary")return [{...f,derived:true,initial:linked?.salary??(args.action?f.initial:""),display:linked?money(linked.salary):undefined}];
 if(f.name==="grade"){
 if(linked&&!linked.grade&&!args.action)return [{...f,depends:who,help:"Data lama belum memuat golongan. Lengkapi sekali sesuai dokumen SDM untuk ditinjau HRD."}];
 return [{...f,derived:true,initial:linked?.grade||(args.action?f.initial:"")}];
 }
 if(f.name==="contractType")return [{...f,options:Object.entries(contractTypes)}];
 if(f.name==="centerId"&&!args.action)return [{...f,depends:who,initial:source?.centerId?String(source.centerId):f.initial}];
 if(f.name==="end"){
 const result=durationFields(type,start,v.months??"12",keepexisting);
 if(type==="PKWT"&&args.oldEnd&&!keepexisting)result.unshift(durationFields(type,start,"12",args.oldEnd)[0]);
 return result;
 }
 return [f];
 });
 }
}
