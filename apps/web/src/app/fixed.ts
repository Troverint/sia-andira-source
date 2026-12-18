// Sales quantities use three decimal places. Payroll and bank values use two.
// Keep exact decimal strings at the form boundary, including partial transactions.
// Form inputs reject empty strings, exponents, overflow and excess precision.
// units() below remains the tolerant reader for normalized database aggregates.
export function parseUnits(value:unknown, places=2):bigint|null {
 if(!Number.isInteger(places) || places<0 || places>17 || (typeof value!=="string"&&typeof value!=="number")) return null;
 const raw=String(value).trim();
 const parts=/^(-?)(\d+)(?:\.(\d+))?$/.exec(raw);
 if(!parts || parts[2].length>18-places || (parts[3]?.length??0)>places)return null;
 return BigInt(parts[1]+parts[2]+(parts[3]??"").padEnd(places,"0"));
}
export function percentage(part:bigint,total:bigint){
 if(total<=0n || part<0n)return "—";
 const scaled=(part*10000n+total/2n)/total;
 return fixed(scaled,2).replace(/\.?0+$/,"").replace(".",",")+"%";
}
export function units(value: unknown, places=2){
 const text=String(value??"0");
 const parts=/^(-?)(\d+)(?:\.(\d+))?$/.exec(text);
 if(!parts)return 0n;
 const fraction=(parts[3]??"").padEnd(places,"0");
 if(/[^0]/.test(fraction.slice(places)))return 0n;
 return BigInt(parts[1]+parts[2]+fraction.slice(0,places));
}
export function fixed(n:bigint,places=2){
 const digits=String(n<0n?-n:n).padStart(places+1,"0");
 return (n<0n?"-":"")+digits.slice(0,-places)+"."+digits.slice(-places);
}
export function lesser(a:bigint,b:bigint){return a<b?a:b}
