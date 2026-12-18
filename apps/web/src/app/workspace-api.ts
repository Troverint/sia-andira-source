import { explain } from "./error-help";
export type Master = {
	id: number;
	kind: string;
	code: string;
	name: string;
	active: number;
	uom: string | null;
 buyPrice?:string;buyRateId?:number;sellPrice?:string;sellRateId?:number;
	version: number;
};
export type User = {
	id: number;
	name: string;
	role: string;
	unit: string;
	permissions: string[];
	assignments: { role: string; unit: string }[];
};
export type DocumentRow = {
	id: number;
	number: string;
	date: string;
	state: string;
	lot: string;
	qty: string;
	amount: string;
	version: number;
	created_by: number;
	approved_by: number | null;
};
export type Detail = DocumentRow & {
	itemId: number;
	locationId: number;
	debitId: number;
	creditId: number;
};
export type CellRow = Record<string, string | number | null>;
export class ApiError extends Error {
	status: number;
	constructor(status: number, message: string) {
		super(message);
		this.status = status;
	}
}
declare const __ANDIRA_API_ORIGIN__: string;
const remote = __ANDIRA_API_ORIGIN__;
const sessionKey = "sia-andira.cf-session.v1";
function sessionValue(value?: string) {
	try {
		if (value === "") sessionStorage.removeItem(sessionKey);
		else if (value) sessionStorage.setItem(sessionKey, value);
		return sessionStorage.getItem(sessionKey);
	} catch {
		throw new ApiError(
			401,
			"Penyimpanan sesi diblokir. Izinkan penyimpanan situs di browser, lalu kembali ke halaman masuk dan pilih akun yang sama.",
		);
	}
}
async function request(
	path: string,
	method = "GET",
	data?: unknown,
	version?: number,
	key?: string,
): Promise<Response> {
	const headers: Record<string, string> = { "X-Andira-Client": "portal" };
	if (data !== undefined) headers["Content-Type"] = "application/json";
	if (version !== undefined) headers["If-Match"] = `"${version}"`;
	if (key) headers["Idempotency-Key"] = key;
	if (remote && path !== "auth/login") {
		const session = sessionValue();
		if (session) headers["X-Andira-Session"] = session;
		else if (path === "auth/me")
			throw new ApiError(
				401,
				explain(path, 401, "Sesi sudah berakhir.", false),
			);
	}
	const r = await fetch(`${remote}/api/v1/${path}`, {
		credentials: remote ? "omit" : "same-origin",
		redirect: "error",
		method,
		headers,
		cache: "no-store",
		body: data === undefined ? undefined : JSON.stringify(data),
	}).catch(() => {
		throw new ApiError(
			0,
			explain(
				path,
				0,
				"Koneksi ke server terputus atau tidak dapat dijangkau.",
				method !== "GET",
			),
		);
	});
	if (remote && (r.status === 401 || (path === "auth/logout" && r.ok)))
		sessionValue("");
	if (!r.ok) {
		const payload = await r.json().catch(() => ({}));
		throw new ApiError(
			r.status,
			explain(
				path,
				r.status,
				typeof payload?.message === "string"
					? payload.message
					: "Layanan belum dapat memproses permintaan.",
				method !== "GET",
			),
		);
	}
	return r;
}
export async function api<T>(
	path: string,
	method = "GET",
	data?: unknown,
	version?: number,
	key?: string,
): Promise<T> {
	const r = await request(path, method, data, version, key);
	const result = await r.json().catch(() => {
		throw new ApiError(
			502,
			explain(
				path,
				502,
				"Jawaban server tidak dapat dibaca.",
				method !== "GET",
			),
		);
	});
	if (remote && path === "auth/login") {
		if (!/^[a-f0-9]{64}$/.test(result?.session ?? ""))
			throw new ApiError(401, explain(path, 401, "Sesi belum aktif.", false));
		sessionValue(result.session);
		delete result.session;
	}
	return result;
}
export async function downloadReport(kind: string, params: string) {
	const res = await request(
		`reports/${encodeURIComponent(kind)}.csv?${params}`,
	);
	if (!res.headers.get("content-type")?.startsWith("text/csv"))
		throw new Error(
			explain("reports", 422, "Berkas yang diterima bukan CSV.", false),
		);
	const url = URL.createObjectURL(await res.blob());
	const link = document.createElement("a");
	link.href = url;
	link.download = `andira-${kind}.csv`;
	document.body.appendChild(link);
	link.click();
	link.remove();
	setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export const labels: Record<string, string> = {
	draft: "Draf",
	submitted: "Menunggu persetujuan",
	approved: "Disetujui",
	posted: "Terposting",
	cancelled: "Dibatalkan",
	item: "Barang",
	location: "Lokasi",
	account: "Akun",
	uom: "Satuan",
	party: "Mitra",
	cost_center: "Pusat biaya",
	create: "Dibuat",
	submit: "Diajukan",
	approve: "Disetujui",
	post: "Diposting",
	return: "Dikembalikan",
	cancel: "Dibatalkan",
	revise: "Direvisi",
};
export const linkDoc = (id: number | string) =>
	`/workspace?doc=${encodeURIComponent(String(id))}`;
const integers = new Intl.NumberFormat("id-ID");
// Keep DECIMAL as text, including trailing zeros and the sign of -0.01.
export function decimal(value: CellRow[string] | undefined, minPlaces = 0) {
	const raw = String(value ?? "—");
	if (!/^-?\d+(\.\d+)?$/.test(raw)) return raw;
	const [whole, digits = ""] = raw.replace(/^-/, "").split(".");
	const fraction = digits.padEnd(minPlaces, "0");
	return (
		(raw.startsWith("-") ? "−" : "") +
		integers.format(BigInt(whole)) +
		(fraction ? "," + fraction : "")
	);
}
export function money(value: string) {
	if (!/^-?\d+(\.\d+)?$/.test(value)) return value;
	return (
		(value.startsWith("-") ? "−Rp" : "Rp") + decimal(value.replace(/^-/, ""), 2)
	);
}
export function formValues(form: HTMLFormElement) {
	return Object.fromEntries(new FormData(form).entries());
}

