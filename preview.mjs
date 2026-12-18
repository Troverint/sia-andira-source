import { createServer } from "node:http";
import worker from "./dist/server/index.js";
import { database } from "./mock-d1.mjs";
import { mkdirSync } from "node:fs";
const port = Number(process.env.PORT || 5198);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error("PORT harus 1024–65535");
const host = "127.0.0.1:" + port;
// Public tunnelling is opt-in. Keep the listener bound to the loopback interface.
const tunnels = process.env.ALLOW_TUNNEL === "1";
const pinned = process.env.TUNNEL_HOST?.toLowerCase();
const tunnelName = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.(?:trycloudflare\.com|ngrok-free\.app)$/;
if (tunnels && pinned && !tunnelName.test(pinned))
	throw Error("TUNNEL_HOST harus nama host tunnel tanpa https:// atau path.");
function requestOrigin(req) {
	const name = req.headers.host?.toLowerCase();
	if (name === host) return "http://" + host;
	if (!tunnels || !name || !tunnelName.test(name) || (pinned && name !== pinned)) return null;
	if (req.socket.remoteAddress !== "127.0.0.1" || req.headers["x-forwarded-proto"] !== "https")
		return null;
	return "https://" + name;
}
const dir = process.env.DATA_DIR || "data";
mkdirSync(dir, { recursive: true });
const DB = database(dir + "/andira.sqlite");
export const server = createServer(async (req, res) => {
	try {
		const origin = requestOrigin(req);
		if (
			!origin ||
			(req.headers.origin !== undefined && req.headers.origin !== origin) ||
			!req.url.startsWith("/") ||
			req.url.startsWith("//") ||
			req.url.includes("\\")
		) {
			res.writeHead(403);
			res.end();
			return;
		}
		const body = [];
		for await (const chunk of req) body.push(chunk);
		const request = new Request(origin + req.url, {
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
server.listen(port, "127.0.0.1", () => console.log("SIA Andira → http://" + host + "/workspace"));
