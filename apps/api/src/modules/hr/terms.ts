import {fail,id,type Actor} from "../../core/foundation.ts";
import {cents,type DB,type Input} from "../purchase/common.ts";
import {contractEnd} from "../../../../../shared/hr-workflows.ts";

export async function assertActive(db: DB, a: Actor, employeeId:unknown) {
 const [inactive]=await db.query("SELECT id FROM dokumen_sdm WHERE unit_code=? AND kind='candidate' AND employee_id=? AND state='Nonaktif' LIMIT 1",[a.unit,id(employeeId)]);
 if(inactive)fail(409,"Karyawan nonaktif. HRD perlu memeriksa riwayat Pelamar. Pilih karyawan aktif untuk transaksi baru.");
}

export async function checkSeats(db: DB, vacancy:{id:number,details:string|Input}){
 const d=typeof vacancy.details==="string"?JSON.parse(vacancy.details):vacancy.details;
 if(d.headcount!=null){
 const [count]=await db.query("SELECT COUNT(*) filled FROM dokumen_sdm WHERE parent_id=? AND kind='candidate' AND employee_id IS NOT NULL",[vacancy.id]);
 if(Number(count.filled)>=Number(d.headcount))fail(409,"Kuota lowongan sudah penuh. HRD perlu memeriksa Pelamar atau mengajukan kebutuhan baru kepada Manajemen.");
 }
 return d;
}

export function applyDuration(b:Input, type:unknown, start:string){
 if(type==="PKWTT"){
  if(b.end||b.months)fail(422,"Kontrak tetap tidak memiliki tanggal akhir. Pilih waktu tertentu untuk menggunakan durasi.");
  return {...b,end:null};
 }
 if(b.months==null)return b; // Existing signed and date-based records retain their exact end date.
 const end=contractEnd(start,Number(b.months));
 if(!end)fail(422,"HRGA perlu memilih durasi dalam bulan penuh dan tanggal mulai yang valid.");
 if(b.end && b.end!==end)fail(409,"Tanggal akhir berbeda dari durasi. HRGA perlu memeriksa kembali tanggal mulai dan durasi.");
 return {...b,end};
}

// Salary is exposed only to the HR roles already allowed to read contracts.
export async function assignmentSources(db:DB,unit:string,employeeId?:number){
 const hires=await db.query(
 "SELECT c.employee_id,v.title,v.reference,JSON_VALUE(v.details,'$.grade') grade,COALESCE(JSON_VALUE(c.details,'$.offeredSalary'),JSON_VALUE(v.details,'$.salary')) salary FROM dokumen_sdm c JOIN dokumen_sdm v ON c.parent_id=v.id AND v.unit_code=c.unit_code AND v.kind='vacancy' WHERE c.unit_code=? AND c.kind='candidate' AND c.state='Diterima' AND c.employee_id IS NOT NULL"+(employeeId?" AND c.employee_id=?":""),
 employeeId?[unit,employeeId]:[unit]);
 const placements=await db.query(
 "SELECT p.employee_id,p.job_title title,p.monthly_salary salary,p.center_id,JSON_VALUE(r.details,'$.grade') grade,r.reference FROM penempatan_karyawan p JOIN karyawan e ON p.employee_id=e.id LEFT JOIN dokumen_sdm r ON r.unit_code=e.unit_code AND r.kind='contract' AND r.employee_id=e.id AND JSON_VALUE(r.details,'$.placementId')=p.id WHERE e.unit_code=?"+(employeeId?" AND e.id=?":"")+" ORDER BY p.starts DESC,p.id DESC",
 employeeId?[unit,employeeId]:[unit]);
 const terms=new Map<number,{employeeId:number,title:string,grade:string,salary:string,centerId?:number,source:string}>();
 for(const r of [...placements,...hires]){
 if(!terms.has(r.employee_id))terms.set(r.employee_id,{employeeId:r.employee_id,title:r.title,grade:r.grade??"",salary:String(r.salary),centerId:r.center_id,source:r.reference??"Penempatan terakhir"});
 }
 return [...terms.values()];
}
export async function checkTerms(db:DB,a:Actor,key:number,data:Input){
 const [source]=await assignmentSources(db,a.unit,key);
 if(!source){
 if(data.positionId){
 const [job]=await db.query("SELECT title,JSON_VALUE(details,'$.grade') grade,JSON_VALUE(details,'$.salary') salary FROM dokumen_sdm WHERE id=? AND unit_code=? AND kind='vacancy' AND state='Disetujui' FOR UPDATE",[id(data.positionId),a.unit]);
 if(!job||data.title!==job.title||(job.grade&&data.grade!==job.grade)||cents(data.salary)!==cents(job.salary)) fail(409,"Sumber jabatan berubah. HRGA perlu memilih kembali jabatan dari lowongan yang disetujui.");
 }
 return;
 }
 if(data.title!==source.title || (source.grade && data.grade!==source.grade) || cents(data.salary)!==cents(source.salary))
 fail(409,"Jabatan, golongan atau gaji berbeda dari data karyawan. HRGA perlu memuat ulang Kontrak kerja dan memeriksa penawaran atau penempatan terakhir bersama HRD.");
}
