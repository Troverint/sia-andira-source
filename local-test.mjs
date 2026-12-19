import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {mkdtempSync,readFileSync,readdirSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {request} from "node:http";
import {database} from "./mock-d1.mjs";
import fixture from "./worker/fixture.json" with {type:"json"};
import metadata from "./worker/metadata.json" with {type:"json"};
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const dir=mkdtempSync(join(tmpdir(),'andira-'));
const port=process.env.TEST_PORT||'25198';
const origin='http://127.0.0.1:'+port;
// Recreate the schema before 0004 and insert a full legacy simulation, including
// existing postings. The migration must change neither balances nor history.
const legacyFile=join(dir,"legacy.sqlite");
const old=new DatabaseSync(legacyFile);
old.exec("CREATE TABLE local_migrations(name TEXT PRIMARY KEY)");
for(const file of readdirSync("drizzle").filter(f=>f.endsWith(".sql") && f<"0004").sort()){
 old.exec(readFileSync(join("drizzle",file),"utf8"));
 old.prepare("INSERT INTO local_migrations VALUES(?)").run(file);
}
old.exec("BEGIN; INSERT INTO demo_state (id,revision) VALUES (1,7)");
const namaLama = new Map([...readFileSync("drizzle/0005_nama_tabel_indonesia.sql","utf8").matchAll(/ALTER TABLE "(\w+)" RENAME TO "(\w+)"/g)].map(([,lama,baru])=>[baru,lama]));
for(const [nama,rows] of Object.entries(fixture)){
 const table=namaLama.get(nama);
 assert.ok(table,nama);
 const fields=old.prepare("PRAGMA table_info("+table+")").all().map(row=>row.name);
 const insert=old.prepare("INSERT INTO "+table+" VALUES("+fields.map(()=>"?").join(",")+")");
 for(const row of rows){
  if(table==="user_roles" && row[1]==="akuntansi" && row[2]==="KEBUN")continue;
  const values=fields.map(name=>row[metadata[nama].fields.indexOf(name)]??null);
  if(table==="production_batches")values[fields.indexOf("shift_name")]="Pagi";
  insert.run(...values);
 }
}
old.exec("COMMIT");
const legacyHistory=db=>["journal_entries","journal_lines","stock_movements","open_items","bank_accounts","payroll_lines","production_batches"].map(t=>db.prepare("SELECT * FROM "+t+" ORDER BY rowid").all());
const history=db=>["jurnal","jurnal_baris","mutasi_persediaan","utang_piutang","kas_bank","rincian_penggajian","batch_produksi"].map(t=>db.prepare("SELECT * FROM "+t+" ORDER BY rowid").all());
const original=legacyHistory(old);
old.close();
for(let i=0;i<2;i++){
 const {db}=database(legacyFile);
 assert.deepEqual(history(db),original);
 const daftarTabel=new Set(db.prepare("SELECT name FROM sqlite_schema WHERE type='table'").all().map(r=>r.name));
 for(const [baru,lama] of namaLama){
  assert.ok(daftarTabel.has(baru),baru);
  assert.ok(!daftarTabel.has(lama),lama);
 }
 for(const [nama,info] of Object.entries(metadata)){
  for(const tabel of [nama,"sementara_"+nama]){
   if(tabel!==nama&&!daftarTabel.has(tabel))continue;
   assert.deepEqual(db.prepare('PRAGMA table_info("'+tabel+'")').all().map(r=>r.name),info.fields,tabel);
  }
 }

 assert.equal(db.prepare("SELECT revision FROM status_demo").get().revision,7);
 for(const name of ["karyawan","penggajian"]){
  for(const prefix of ["","sementara_"]){
   const names=db.prepare("PRAGMA table_info("+prefix+name+")").all().map(f=>f.name);
   assert.deepEqual(names,metadata[name].fields);
  }
 }
 assert.equal(db.prepare("SELECT count(*) n FROM peran_pengguna WHERE role_code='akuntansi' AND unit_code='KEBUN'").get().n,1);
 assert.equal(db.prepare("SELECT COUNT(*) n FROM pengguna WHERE password_hash IS NULL").get().n,15);
 assert.equal(db.prepare("pragma foreign_key_check").all().length,0);
 db.exec("BEGIN; UPDATE karyawan SET user_id=5 WHERE id=1");
 assert.throws(()=>db.exec("UPDATE karyawan SET user_id=5 WHERE id=2"),/UNIQUE/);
 db.exec("ROLLBACK");
 db.close();
}

// Exercise the proxy boundary locally without opening a tunnel or sending traffic off-device.
function proxy(host,proto="https",from="https://"+host,path="auth/login",cookie=""){
 return new Promise((resolve,reject)=>{
  const req=request({hostname:"127.0.0.1",port,path:"/api/v1/"+path,method:"POST",
   headers:{host,origin:from,cookie,"x-forwarded-proto":proto,"x-andira-client":"portal","content-type":"application/json"}},
   res=>{res.resume();res.on("end",()=>resolve({status:res.statusCode,cookie:res.headers["set-cookie"]?.[0]}))});
  req.on("error",reject);
  req.end(JSON.stringify(path==="auth/login"?{demoRole:"sales"}:{}));
 });
}
const host="andira-test.trycloudflare.com";
for(const mode of ["local","tunnel","pinned"]){
 const first=mode==="local";
 const child=spawn(process.execPath,['preview.mjs'],{env:{...process.env,PORT:port,DATA_DIR:dir,ALLOW_TUNNEL:first?"0":"1",TUNNEL_HOST:mode==="pinned"?host:""},stdio:['ignore','pipe','inherit']});
 const exit=once(child,'exit');
 try{
 await Promise.race([once(child.stdout,'data'),exit.then(()=>{throw Error('Port uji tidak tersedia')})]);
 assert.equal((await proxy("localhost:"+port)).status,403);
 assert.equal((await proxy(host+".invalid")).status,403);
 assert.equal((await proxy("demo.ngrok-free.app")).status,mode==="tunnel"?200:403);
 assert.equal((await proxy(host,"http")).status,403);
 assert.equal((await proxy(host,"https","https://other.trycloudflare.com")).status,403);
 const login=await proxy(host);
 assert.equal(login.status,first?403:200);
 if(!first){
  assert.match(login.cookie,/; Secure/);
  const exit=await proxy(host,"https","https://"+host,"auth/logout",login.cookie.split(";")[0]);
  assert.equal(exit.status,200);
  assert.match(exit.cookie,/Max-Age=0; Secure/);
 }
 let cookie='';
 async function api(path,data){
 const res=await fetch(origin+'/api/v1/'+path,{method:data?'POST':'GET',headers:{origin,cookie,'content-type':'application/json','x-andira-client':'portal'},body:JSON.stringify(data)});
 assert.equal(res.status,200,path);
 if(res.headers.has('set-cookie')){
  assert.doesNotMatch(res.headers.get("set-cookie"),/; Secure/);
  cookie=res.headers.get("set-cookie").split(';')[0];
 }
 return res.json()
 }
 assert.equal((await fetch(origin+'/workspace')).status,200);
 assert.equal((await api("demo/cycles")).data.length,4);
 assert.equal((await api('auth/demo-accounts')).roles.length,15);
 await api('auth/login',{demoRole:'admin'});
 if(first)await api('positions',{title:'Uji persistensi',grade:'G2',salary:'5000000',previousId:-1});
 assert.equal((await api('positions')).filter(r=>r.title==='Uji persistensi').length,1);
 await api('auth/logout',{});
 }finally{child.kill();await exit;}
}
// Linking uses an explicit local owner action and cannot silently remap accounts.
function link(number,role,apply=false) {
 return spawnSync(process.execPath,["link-employee.mjs","PKS",number,role,...(apply?["--apply"]:[])],{encoding:"utf8",env:{...process.env,DATA_DIR:dir}});
}
const checkDB=new DatabaseSync(join(dir,"andira.sqlite"),{readOnly:true});
const snap=()=>checkDB.prepare("SELECT user_id,revision FROM karyawan CROSS JOIN status_demo WHERE number='DEMO-PKS-01'").get();
const beforeLink=snap();
assert.equal(link("DEMO-PKS-01","finance").status,0);
assert.deepEqual(snap(),beforeLink);
assert.equal(link("DEMO-PKS-01","finance",true).status,0);
assert.equal(snap().user_id,6);
assert.equal(snap().revision,beforeLink.revision+1);
assert.equal(link("DEMO-PKS-01","finance",true).status,0);
assert.equal(link("DEMO-PKS-01","hrd",true).status,1);
assert.equal(link("DEMO-PKS-02","finance",true).status,1);
assert.equal(link("DEMO-PKS-02","unknown",true).status,1);
assert.equal(snap().revision,beforeLink.revision+1);
assert.equal(snap().user_id,6);
checkDB.close();
console.log('Migrasi lama, identitas penerima, 15 akun tanpa sandi, restart, batas host, dua jenis tunnel dan cookie OK');
