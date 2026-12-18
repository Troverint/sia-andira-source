import {useEffect,useState} from "react";
import {api,money} from "./workspace-api";
import {RupiahInput} from "./RupiahInput";
type Job={id:number;title:string;salary:string;grade:string};
export function JobRates({run}:{run:(task:()=>Promise<void>,success?:string)=>void}){
 const [jobs,setJobs]=useState<Job[]>([]);
 const [choice,select]=useState("");
 const [failed,setFailed]=useState(false);
 const [revision,reload]=useState(0);
 useEffect(()=>{
  let active=true;
  setFailed(false);
  api<Job[]>("positions").then(rows=>{if(active)setJobs(rows)}).catch(()=>{if(active)setFailed(true)});
  return ()=>{active=false};
 },[revision]);
 const job=jobs.find(j=>j.title===choice);
 return <section className="item-rates">
 <h2>Jabatan dan gaji</h2>
 <p>HRD memilih jabatan saat membuka lowongan. Golongan dan gaji terisi otomatis. Nilai awal untuk simulasi. Perubahan hanya berlaku untuk pengajuan berikutnya di unit ini.</p>
 {failed?<button onClick={()=>reload(n=>n+1)}>Muat ulang daftar jabatan</button>:!jobs.length?<p role="status">Memuat jabatan…</p>:
 <form onSubmit={e=>{
 e.preventDefault();
 const data=Object.fromEntries(new FormData(e.currentTarget));
 run(async()=>{await api("positions","POST",{...data,title:job?.title??data.title,previousId:job?.id??-1});select("");setJobs([]);reload(n=>n+1)},"Jabatan tersimpan. HRD dapat memuat ulang daftar lowongan.");
 }}>
 <div className="fields">
 <div className="purchase-field"><label htmlFor="job-list">Jabatan</label>
 <select id="job-list" required value={choice} onChange={e=>select(e.target.value)}>
 <option value="">Pilih jabatan</option><option value="__add">+ Tambah jabatan</option>
 {jobs.map(j=><option key={j.title} value={j.title}>{j.title} · {j.grade} · {money(j.salary)}</option>)}</select></div>
 {choice==="__add"&&<div className="purchase-field"><label htmlFor="job-title">Nama jabatan</label><input id="job-title" name="title" required maxLength={100}/></div>}
 {choice&&<><div className="purchase-field"><label htmlFor="job-grade">Golongan</label>
 <select id="job-grade" name="grade" key={choice} required defaultValue={job?.grade??""}><option value="">Pilih golongan</option>{[1,2,3,4,5,6,7].map(n=><option key={n}>G{n}</option>)}</select></div>
 <div className="purchase-field"><label htmlFor="job-pay">Gaji pokok per bulan (Rp)</label>
 <RupiahInput name="salary" key={choice} initial={job?.salary} id="job-pay" min={0.01} required/></div></>}
 </div>
 {choice&&<button type="submit">Simpan jabatan</button>}
 </form>}
 </section>
}
