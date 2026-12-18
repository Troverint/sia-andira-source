// Sales quantities use three decimal places. Payroll and bank values use two.
// Keep exact decimal strings at the form boundary, including partial transactions.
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
