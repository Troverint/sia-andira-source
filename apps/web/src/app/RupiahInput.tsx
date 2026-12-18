import {useEffect,useRef,useState, type InputHTMLAttributes} from "react";
import {units} from "./fixed";
export function amountText(value:string){
 if(!value)return "";
 const [whole,cents] = value.split(".");
 return whole.replace(/\B(?=(\d{3})+(?!\d))/g,".")+(cents===undefined?"":","+cents);
}
export function amountValue(typed:string){
 const v=typed.trim().replace(/^rp\.?\s*/i,"").replace(/[\u00a0\u202f ]/g,"");
 if(!v)return "";
 // A single period with 3 digits after it is a thousands separator.
 // Accept a decimal point in pasted plain API values, and comma for local input.
 if(/^\d+\.\d{1,2}$/.test(v))return v;
 if(!/^(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{0,2})?$/.test(v))return null;
 if(v.startsWith(".")||v.includes(".."))return null;
 return v.replaceAll(".","").replace(",",".").replace(/^0+(?=\d)/,"");
}
type Props=Omit<InputHTMLAttributes<HTMLInputElement>,"type"|"value"|"defaultValue"|"onChange"|"min"> & {name:string;initial?:string;min?:number;onAmount?:(s:string)=>void};
export function RupiahInput({name,initial="",min=0,onAmount,...rest}:Props){
 const ref=useRef<HTMLInputElement>(null);
 const [text,setText]=useState(()=>amountText(initial));
 useEffect(()=>{
 const input=ref.current,form=input?.form;
 if(!input||!form)return;
 function canonical(e:FormDataEvent){
 if(!input||!e.formData.has(name))return;
 const raw=amountValue(input.value);
 e.formData.set(name,raw?.replace(/\.$/,"")??"");
 }
 function reset(){setText(amountText(initial));input?.setCustomValidity("")}
 form.addEventListener("formdata",canonical);form.addEventListener("reset",reset);
 return ()=>{form.removeEventListener("formdata",canonical);form.removeEventListener("reset",reset)};
 },[name,initial]);
 return <input {...rest} type="text" ref={ref} name={name} className="rupiah-input" inputMode="decimal" autoComplete="off" placeholder={rest.placeholder??"Contoh 15.000"} value={text} data-money="rupiah" data-display={text?"Rp"+text:""} onChange={e=>{
 const input=e.currentTarget,typed=input.value,at=input.selectionStart??typed.length;
 const before=typed.slice(0,at).replaceAll(".","").length;
 const keyboard=(e.nativeEvent as InputEvent).inputType;
 const grouped=text.includes(".")&&keyboard!=="insertFromPaste"&&typed.length<=text.length+1;
 const raw=amountValue(grouped?typed.replaceAll(".",""):typed.replace(/^(\d+)\.$/,"$1"));
 const problem=raw===null?"Isi rupiah tanpa nilai negatif. Gunakan koma untuk sen, misalnya 15.000,50.":raw&&raw.split(".")[0].length>16?"Maksimal 16 angka sebelum koma.":raw&&units(raw.replace(/\.$/,""))<units(String(min))?"Jumlah minimal Rp"+amountText(String(min))+".":"";
 input.setCustomValidity(problem);
 const result=raw===null?typed:amountText(raw);
 setText(result);
 onAmount?.(problem?"":raw?.replace(/\.$/,"")??"");
 if(result!==typed&&at<typed.length){
 let pos=0,left=before;
 while(pos<result.length&&left>0)if(result[pos++]!==".")left--;
 queueMicrotask(()=>{if(input.isConnected&&document.activeElement===input)input.setSelectionRange(pos,pos)});
 }
 }}/>;
}
