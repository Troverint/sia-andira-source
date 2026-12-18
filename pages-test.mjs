import assert from 'node:assert/strict';
import {spawnSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import worker from './dist/server/index.js';
import {database} from './mock-d1.mjs';

const DB=database();
import {pagesOrigin as origin} from "./shared/pages.ts";
const base="https://andira.invalid/api/v1/";
const call=(path,{method="GET",data,headers={}}={})=>worker.fetch(
  new Request(base+path,{method,headers:{origin,"X-Andira-Client":"portal",...headers},
    body:data ? JSON.stringify(data): undefined}),{DB});
assert.equal((await (await call("demo/cycles")).json()).data.length,4);
assert.equal((await call("auth/login",{method:"POST",data:{demoRole:"owner"}})).status,403);
const login={method:"POST",data:{demoRole:"hrd"}};
const preflight=await call("auth/login",{method:"OPTIONS",headers:{"Access-Control-Request-Method":"POST","Access-Control-Request-Headers":"content-type,x-andira-client,x-andira-session"}});
assert.equal(preflight.status,204);
assert.equal(preflight.headers.get("Access-Control-Allow-Origin"),origin);
assert.equal(preflight.headers.has("Access-Control-Allow-Credentials"),false);
for(const method of ["GET","POST","PATCH"])assert.ok(preflight.headers.get("Access-Control-Allow-Methods").includes(method));
for(const header of ["if-match","idempotency-key","x-andira-session"])assert.ok(preflight.headers.get("Access-Control-Allow-Headers").toLowerCase().includes(header));
for(const bad of ["null",origin+".invalid","https://untrusted.invalid"]){
  for(const test of [login,{method:"OPTIONS"}]){
    const res=await call("auth/login",{...test,headers:{origin:bad}});
    assert.equal(res.status,403);
    assert.equal(res.headers.has("access-control-allow-origin"),false);
  }
}
const same=await call("auth/login",{...login,headers:{origin:new URL(base).origin}});
assert.deepEqual(await same.json(),{ok:true});
assert.match(same.headers.get("set-cookie"),/; Secure/);
const cookie=same.headers.get("set-cookie").split(";")[0];
const meWithCookie=await call("auth/me",{headers:{cookie}});
assert.equal(meWithCookie.status,401);
assert.equal(meWithCookie.headers.get("access-control-allow-origin"),origin);
const valid=await call("auth/login",login);
assert.equal(valid.status,200);
assert.equal(valid.headers.has("set-cookie"),false);
const {session}=await valid.json();
assert.match(session,/^[a-f0-9]{64}$/);
const headers={"X-Andira-Session":session};
assert.equal((await call("auth/me",{headers:{...headers,origin:new URL(base).origin}})).status,401);
assert.equal((await (await call("auth/me",{headers})).json()).role,"hrd");
assert.equal((await call("sales",{headers})).status,403);
assert.equal((await call("finance",{headers})).status,403);
const reports=await (await call("reports",{headers})).json();
const csv=await call("reports/"+reports[0]+".csv",{headers});
assert.equal(csv.status,200);
assert.match(csv.headers.get("content-type"),/^text\/csv/);
assert.equal(csv.headers.get("access-control-allow-origin"),origin);
const logout=await call("auth/logout",{method:"POST",headers});
assert.equal(logout.status,200);
assert.equal(logout.headers.has("set-cookie"),false);
assert.equal((await call("auth/me",{headers})).status,401);
assert.equal((await call("auth/me",{headers:{origin:new URL(base).origin,cookie}})).status,200);
// Build a separate static site without contacting a live service.
const env = {...process.env, ANDIRA_PAGES_PATH: "/kelas/demo/",
  ANDIRA_PAGES_ORIGIN: "https://training.invalid", ANDIRA_API_ORIGIN: "https://api.training.invalid"};
const custom = spawnSync(process.execPath, ["build.mjs","--pages"], {env,encoding:"utf8"});
assert.equal(custom.status, 0, custom.stderr);
const root = custom.stdout.trim();
const html = readFileSync(join(root,"index.html"),"utf8");
assert.ok(html.includes("connect-src "+env.ANDIRA_API_ORIGIN+";"));
const script = html.match(/src="\/kelas\/demo\/assets\/([a-zA-Z0-9_.-]+\.js)"/);
assert.ok(script, "Jalur aset mengikuti lokasi situs");
const browserCode = readFileSync(join(root,"assets",script[1]),"utf8");
assert.ok(browserCode.includes(env.ANDIRA_API_ORIGIN));
assert.ok(!browserCode.includes("/workspace?"));
for (const override of [
  {ANDIRA_API_ORIGIN:"https://api.training.invalid/data"},
  {ANDIRA_PAGES_ORIGIN:"http://training.invalid"},
  {ANDIRA_PAGES_PATH:"//training.invalid/"}
]) {
  const invalid = spawnSync(process.execPath,["--input-type=module","-e","import './shared/pages.ts'"],
    {env:{...env,...override},encoding:"utf8"});
  assert.notEqual(invalid.status,0);
  assert.match(invalid.stderr,/Gunakan origin HTTPS|Path Pages harus/);
}
console.log("Pages OK: exact origin, preflight, independent sessions, CSV, logout and custom build");
