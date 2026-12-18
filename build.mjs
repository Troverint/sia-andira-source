import { build } from "esbuild";
import {
	readFileSync as read,
	writeFileSync as write,
	mkdirSync,
	existsSync,
	mkdtempSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { resolve, basename } from "node:path";
import { pagesPath, cloudAPI, pagesOrigin } from "./shared/pages.ts";
const pages = process.argv.includes("--pages");
const assets = pages ? pagesPath + "assets" : "/assets";
// Only package artwork supplied by the owner. Keep the existing vector
// for checkouts that do not include the approved PNGs.
const artwork = [];
function brandImage(name, icon = false) {
	const file = resolve("apps/web/src/assets", name + ".png");
	if (!existsSync(file)) return "";
	const contents = read(file);
	if (
		contents.length < 33 ||
		contents.toString("hex", 0, 8) !== "89504e470d0a1a0a" ||
		contents.toString("ascii", 12, 16) !== "IHDR" ||
		(icon && (contents.readUInt32BE(16) !== 48 || contents.readUInt32BE(20) !== 48))
	)
		throw Error(
			icon ? "Favicon daun harus berupa PNG 48 × 48." : "Gunakan logo daun berformat PNG.",
		);
	const hash = createHash("sha256").update(contents).digest("hex").slice(0, 12);
	const path = name + "-" + hash + ".png";
	artwork.push({ path, contents });
	return assets + "/" + path;
}
const leaf = brandImage("logo-andira-daun");
const icon = leaf && brandImage("favicon-andira-daun", true);

// Keep the same links and query parameters in both distributions. Only rewrite
// quoted workspace URLs at build time, never arbitrary text or API inputs.
const projectLinks = {
	name: "project-links",
	setup(builder) {
		builder.onLoad({ filter: /[\\/]apps[\\/]web[\\/]src[\\/].*\.tsx?$/ }, ({ path }) => ({
			contents: read(path, "utf8").replace(/(["'`])\/workspace(?=[?"'`])/g, "$1" + pagesPath),
			loader: path.endsWith(".tsx") ? "tsx" : "ts",
		}));
	},
};
const web = await build({
	entryPoints: ["apps/web/src/main.tsx"],
	bundle: true,
	format: "esm",
	jsx: "automatic",
	write: false,
	outdir: "web",
	minify: true,
	entryNames: "portal-[hash]",
	assetNames: "[name]-[hash]",
	publicPath: assets,
	plugins: pages ? [projectLinks] : [],
	loader: { ".png": "file", ".jpg": "file", ".woff2": "file" },
	define: {
		"process.env.NODE_ENV": '"production"',
		__ANDIRA_LEAF__: JSON.stringify(leaf),
		__ANDIRA_API_ORIGIN__: JSON.stringify(pages ? cloudAPI : ""),
	},
});
const content = {};
let html = read("apps/web/index.html", "utf8");
if (leaf) {
	const size = icon ? ' sizes="48x48"' : "";
	html = html.replace(
		/<link rel="icon"[^>]*>/,
		'<link rel="icon" type="image/png"' + size + ' href="' + (icon || leaf) + '">',
	);
}
const files = [...web.outputFiles, ...artwork];
for (const f of files) {
	const p = assets + "/" + basename(f.path);
	if (p.endsWith(".js")) html = html.replace("/src/main.tsx", p);
	if (p.endsWith(".css"))
		html = html.replace("</head>", '<link rel="stylesheet" href="' + p + '"></head>');
	content[p] = Buffer.from(f.contents).toString("base64");
}
if (pages) {
	const csp =
		"default-src 'self'; connect-src " +
		cloudAPI +
		"; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; form-action 'self'";
	html = html.replace(
		"<head>",
		'<head><meta http-equiv="Content-Security-Policy" content="' +
			csp +
			'"><meta name="referrer" content="no-referrer">',
	);
	mkdirSync(".cache", { recursive: true });
	const output = mkdtempSync(resolve(".cache/public-"));
	mkdirSync(resolve(output, "assets"));
	for (const f of files) {
		if (!/\.(woff2|css|js|jpg|png)$/.test(f.path)) throw Error("Unexpected web file");
		if (f.path.endsWith(".js") && f.text.includes("/workspace?")) throw Error("Unmapped link");
		write(resolve(output, "assets", basename(f.path)), f.contents);
	}
	write(resolve(output, "index.html"), html);
	write(resolve(output, ".nojekyll"), "");
	const licenses = [
		"@fontsource-variable/plus-jakarta-sans",
		"react",
		"react-dom",
		"scheduler",
	].map((name) => name + "\n" + read(resolve("node_modules", name, "LICENSE"), "utf8"));
	write(resolve(output, "licenses.txt"), licenses.join("\n\n"));
	console.log(output);
	process.exit(0);
}
content["/workspace"] = Buffer.from(html).toString("base64");
mkdirSync("dist/server", { recursive: true });

await build({
	entryPoints: ["worker/index.ts"],
	bundle: true,
	format: "esm",
	target: "es2022",
	minify: true,
	outfile: "dist/server/index.js",
	alias: { "node:crypto": resolve("apps/api/src/auth/password.ts") },
	define: {
		RELEASE_FILES: JSON.stringify(content),
		__ANDIRA_PAGES__: JSON.stringify({ pagesOrigin, pagesPath, cloudAPI }),
	},
});
console.log("Worker and", Object.keys(content).length, "web resources ready.");
