// Weight in grams, amounts in 1/100 rupiah. Match the posting layer's half-up rounding.
// Fixed simulation rate for new and revised contracts. An existing agreement keeps the rate stored on that version.
export const CONTRACT_TAX = 11;
export const SHIFTS = ["Shift 1","Shift 2","Shift 3"] as const;
export const KG_PER_MINUTE = 500n;
export function suggestedDay(open: string[], today = jakartaToday()) {
 if (!open.length || open.includes(today.slice(0,7))) return today;
 const past = open.filter(m=>m<today.slice(0,7)).sort().at(-1);
 if (!past) return [...open].sort()[0]+"-01";
 const [year,month] = past.split("-").map(Number);
 return new Date(Date.UTC(year,month,0)).toISOString().slice(0,10);
}
export function salesValue(grams:bigint,price:bigint,taxBps:number){
 const net=(grams*price+500n)/1000n;
 const tax=(net*BigInt(taxBps)+5000n)/10000n;
 return {net,tax,total:net+tax};
}
export function requiredDeposit(total:bigint,percent:unknown,nominal:bigint){
 if(total===0n)return 0n;
 if(percent==null||percent==="")return nominal;
 return (total*BigInt(String(percent))+50n)/100n;
}
export function jakartaToday(){
 return new Date(Date.now()+7*3600000).toISOString().slice(0,10);
}
