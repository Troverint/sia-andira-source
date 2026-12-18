import type { Derive, Field } from "../m3/Operations";

export const stopReasons=["Perawatan terjadwal","Gangguan mesin","Pasokan listrik terputus","Menunggu bahan baku","Pembersihan mesin","Pemeriksaan keselamatan","Gangguan operasional lain"];
export function elapsed(min:number){
 return [min>=60?Math.floor(min/60)+" jam":"",min%60>0?min%60+" menit":""].filter(Boolean).join(" ")||"0 menit";
}
export function timing(minutes="480",downtime="0",savedReason=""):Field[]{
 return [
 {name:"minutes",type:"number",label:"Durasi kerja (menit)",min:1,step:"1",initial:minutes,help:"Total waktu kerja termasuk waktu henti. 8 jam = 480 menit."},
 {name:"downtime",type:"number",label:"Waktu henti mesin (menit)",min:0,step:"1",initial:downtime,help:"Jumlahkan semua menit mesin berhenti. Isi 0 jika tidak ada."},
 {name:"stopReason",label:"Alasan utama waktu henti",options:Array.from(new Set([...stopReasons,...(savedReason?[savedReason]:[])])).map(s=>[s,s]),initial:savedReason}
 ];
}
export function checkTime(v:Record<string,string>){
 const minutes=Number(v.minutes),down=Number(v.downtime);
 if(!Number.isInteger(minutes)||minutes<1||minutes>1440)return "Durasi kerja harus 1–1.440 menit. Untuk 8 jam, isi 480.";
 if(!Number.isInteger(down)||down<0||down>=minutes)return "Isi waktu henti 0–"+(minutes-1)+" menit. Sisakan waktu kerja efektif untuk mengolah buah.";
 return "";
}
export const deriveTiming:Derive=(v,base)=>{
 const down=Number(v.downtime), minutes=Number(v.minutes),effective=minutes-down;
 const fields=base.filter(f=>f.name!=="stopReason"||down>0);
 if(checkTime(v)||v.downtime==="")return fields;
 return [...fields,{name:"timeSummary",label:"Durasi kerja efektif",derived:true,initial:String(effective),display:elapsed(effective),help:minutes+" − "+down+" = "+effective+" menit. Kapasitas hingga "+(effective*500).toLocaleString("id-ID")+" kg pada 30 ton/jam."}];
}
