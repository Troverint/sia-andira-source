// Only these public settings are read during build. Do not embed process.env.
type Config = { pagesOrigin: string; pagesPath: string; cloudAPI: string };
declare const __ANDIRA_PAGES__: Config;
function publicOrigin(value: string) {
	const url = new URL(value);
	if (url.protocol !== "https:" || url.origin !== value.replace(/\/$/, ""))
		throw new Error("Gunakan origin HTTPS tanpa path, query, sandi, atau fragmen.");
	return url.origin;
}
const config =
	typeof __ANDIRA_PAGES__ !== "undefined"
		? __ANDIRA_PAGES__
		: {
				pagesOrigin: process.env.ANDIRA_PAGES_ORIGIN || "https://troverint.github.io",
				pagesPath: process.env.ANDIRA_PAGES_PATH || "/sia-andira/",
				cloudAPI:
					process.env.ANDIRA_API_ORIGIN || "https://sia-andira.andira-public-demo.workers.dev",
			};
export const pagesOrigin = publicOrigin(config.pagesOrigin);
export const cloudAPI = publicOrigin(config.cloudAPI);
export const pagesPath = config.pagesPath;
if (!/^\/(?:[a-zA-Z0-9_-]+\/)*$/.test(pagesPath))
	throw new Error("Path Pages harus seperti /sia-andira/.");
