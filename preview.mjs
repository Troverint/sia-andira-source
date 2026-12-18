import { createServer } from "node:http";
import worker from "./dist/server/index.js";
import { database } from "./mock-d1.mjs";
import {mkdirSync} from "node:fs";
const port=Number(process.env.PORT||5198);
if(!Number.isInteger(port)||port<1024||port>65535)throw Error("PORT harus 1024–65535");
const host="127.0.0.1:"+port;
const dir=process.env.DATA_DIR||"data";
mkdirSync(dir,{recursive:true});
const DB=database(dir+"/andira.sqlite");
export const server = createServer(async (req, res) => {
	try {
		if(req.headers.host!==host || (req.headers.origin && req.headers.origin!=="http://"+host)){res.writeHead(403);res.end();return}
const body = [];
		for await (const chunk of req) body.push(chunk);
		const request = new Request("http://" + req.headers.host + req.url, {
			method: req.method,
			headers: req.headers,
			body: body.length ? Buffer.concat(body) : undefined,
		});
		const r = await worker.fetch(request, { DB });
		res.writeHead(r.status, Object.fromEntries(r.headers));
		res.end(Buffer.from(await r.arrayBuffer()));
	} catch (err) {
		console.error(err.message);
		res.writeHead(500);
		res.end();
	}
});
server.listen(port, "127.0.0.1", () => console.log("SIA Andira → http://"+host+"/workspace"));


