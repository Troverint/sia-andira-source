import {useId,useState} from "react";
import {money} from "./workspace-api";
import "./assisted-fields.css";

export function AmountHint({value,id}:{value:string;id:string}){
 return /^\d+(\.\d{1,2})?$/.test(value)&&Number(value)>0?<small id={id} className="amount-helper">{money(value)}</small>:null
}
// One identifier per draft. Re-rendering or retrying a failed request must keep it.
export function documentNumber(code:string) {
 const date=new Date().toLocaleDateString("sv-SE",{timeZone:"Asia/Jakarta"}).slice(2).replaceAll("-","");
 const chars="23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
 return code+"-"+date+"-"+Array.from(crypto.getRandomValues(new Uint8Array(8)),n=>chars[n%32]).join("");
}

export function Automatic({id,name,label,value,help,display}:{id:string;name:string;label:string;value:string;help?:string;display?:string}){
 const shown=display??(/^\d{4}-\d\d-\d\d$/.test(value)?value.split("-").reverse().join("/"):value);
 return <div className="purchase-field auto-field">
 <div className="field-label"><label htmlFor={id+"-shown"}>{label}</label><small>Otomatis</small></div>
 <input id={id} name={name} data-label={label} readOnly value={value} aria-describedby={help?id+"-source":undefined} data-display={shown} className="auto-raw" tabIndex={-1} aria-hidden="true"/>
 <output id={id+"-shown"} aria-describedby={help?id+"-source":undefined} aria-live="polite" className="auto-value">{shown||"—"}</output>
 {help&&<small id={id+"-source"}>{help}</small>}
 </div>
}

export function noteChoices(context:string){
 if(/dasar komponen|hitung atau revisi komponen/i.test(context))return ["Sesuai kontrak dan presensi","Sesuai rincian tunjangan dan potongan","Koreksi sesuai hasil verifikasi"];
 if(/revisi tanggal/i.test(context))return ["Penyesuaian awal masa kerja","Koreksi tanggal sesuai kontrak","Tanggal semula masuk periode tertutup"];
 if(/tolak|ditolak|penolakan|kembalikan|pengembalian|reject|return/i.test(context))return ["Dokumen tidak lengkap", "Data tidak sesuai","Perlu perbaikan perhitungan","Bukti belum sesuai"];
 if(/pertimbangkan|pending/i.test(context))return ["Dipertimbangkan","Menunggu kelengkapan dokumen","Menunggu konfirmasi"];
 if(/setujui|persetujuan|approve|terima sebagai/i.test(context))return ["Setuju","Dokumen dan data sesuai","Sesuai hasil pemeriksaan"];
 if(/nonaktif/i.test(context))return ["Masa kerja selesai","Batal bergabung","Mengundurkan diri","Kesalahan pencatatan"];
 if(/akhiri|batalkan|pembatalan/i.test(context))return ["Masa kerja selesai","Permintaan dibatalkan","Data tercatat ganda","Kesalahan pencatatan"];
 if(/perubahan periode/i.test(context))return ["Awal periode pencatatan","Pemeriksaan periode selesai","Perbaikan data yang disetujui"];
 if(/koreksi|ubah|perubahan/i.test(context))return ["Perbaikan data","Penyesuaian periode","Koreksi perhitungan","Perubahan berdasarkan dokumen terbaru"];
 if(/verifikasi|validasi|posting|pengesahan/i.test(context))return ["Sesuai dokumen sumber","Sudah diperiksa","Sesuai hasil rekonsiliasi"];
 if(/cuti/i.test(context))return ["Cuti tahunan","Keperluan keluarga","Izin pribadi","Sakit"];
 if(/presensi|lembur|panen/i.test(context))return ["Sesuai jadwal kerja","Lembur sesuai penugasan","Sesuai rekap lapangan","Izin","Cuti"];
 if(/kinerja/i.test(context))return ["Sesuai target","Melebihi target","Perlu pendampingan"];
 if(/gaji|komponen|potongan/i.test(context))return ["Sesuai kontrak dan rekap presensi","Sesuai rincian tunjangan dan potongan","Sesuai aturan penggajian"];
 if(/grading|mutu|QC/i.test(context))return ["Sesuai hasil uji","Memenuhi spesifikasi","Tidak memenuhi spesifikasi","Perlu uji ulang"];
 if(/alasan jika hasil nol/i.test(context))return ["Tidak ada hasil layak","Proses terhenti","Bahan tidak sesuai"];
 if(/transfer|alokasi|biaya/i.test(context))return ["Sesuai perhitungan biaya","Sesuai bukti transfer internal","Sesuai alokasi yang diperiksa"];
 if(/pelamar|posisi|lowongan/i.test(context))return ["Sesuai hasil seleksi","Sesuai kebutuhan unit","Sesuai penawaran"];
 if(/retur/i.test(context))return ["Barang rusak","Mutu tidak sesuai","Jumlah tidak sesuai"];
 if(/pemilihan|termin/i.test(context))return ["Harga dan termin sesuai penawaran","Sesuai perbandingan pemasok","Ketersediaan sesuai kebutuhan"];
 if(/pembelian|pengadaan|penawaran|anggaran/i.test(context))return ["Kebutuhan operasional","Pengisian stok","Sesuai penawaran pemasok","Sesuai dokumen pembelian"];
 return ["Sesuai dokumen sumber","Sesuai hasil pemeriksaan","Sesuai kebutuhan unit"];
}

export function NoteSelect({id,name,context,initial,optional,choices,describedBy,invalid}:{id?:string;name:string;context:string;initial?:string;optional?:boolean;choices?:string[];describedBy?:string;invalid?:boolean}){
 const uid=useId(), inputId=id??uid;
 const [other,setOther]=useState(false);
 const values=Array.from(new Set([...(initial?[initial]:[]),...(choices??noteChoices(context))]));
 return <>
 <select aria-invalid={invalid||undefined} aria-describedby={describedBy} id={inputId} required={!optional} name={other?undefined:name} defaultValue={initial||""} onChange={e=>setOther(e.currentTarget.value==="__other")}>
 <option value="">{optional?"Tanpa catatan":"Pilih catatan…"}</option>
 {values.map(v=><option key={v} value={v}>{v}</option>)}
 <option value="__other">Lainnya, tulis sendiri</option>
 </select>
 {other&&<><label htmlFor={inputId+"-custom"}>Catatan khusus</label><input id={inputId+"-custom"} name={name} required pattern=".*\S.*" maxLength={200}/></>}
 </>
}
