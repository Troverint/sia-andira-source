import {assist,capacity,available,prefixes,preset,type Position,type Lot,type Vacancy} from "./assistance";
import {contractTypes} from "../../../../../shared/hr-workflows";
import {money} from "../../app/workspace-api";
import { Breakdown } from "../../app/RecordTools";
import { ErrorHelp } from "../../app/ErrorHelp";
import { Reference, searchText } from "../../app/References";
import { focusSection } from "../../app/destinations";
import { FieldSummary } from "../../app/UnitOverview";
import { Loading } from "../../app/Loading";
import { useEffect, useRef, useState } from "react";
import {
	historyWarning,
	contractWarning,
	workflows,
	actionLabels,
	canRead,
	type FieldSpec,
} from "../../../../../shared/hr-workflows";
import {
	api,
	type User,
	type Master,
	type CellRow,
} from "../../app/workspace-api";
import {
	Form,
	Table,
	choose,
	field,
	onDate,
	type Field,
	type Option,
} from "../m3/Operations";
type Row = Vacancy & {
 parent_id?:number;
	id: number;
	kind: string;
	state: string;
	title: string;
	employee: string | null; employee_id?:number;
	day: string;
	reference: string;
	created_by: number;
	version: number;
};
type Overview = {
	closedMonths?: string[];
 positions:Position[];terms:Position[];jobs:Position[];lots:Lot[];batches:{reference:string;month_key:string}[];
	rows: Row[];
	employees: { id: number; name: string; number: string }[];
	items: { id: number; name: string }[];
};
type Detail = {
	id: number;
	details: Record<string, string | number | null>;
	history: CellRow[];
};
const label = (key: string) =>
	Object.values(workflows)
		.flatMap((w) => [...w.fields, ...w.steps.flatMap((s) => s.fields)])
		.find((f) => f.key === key)?.label ??
	{
		agreedSalary:"Gaji disepakati per bulan",positionId:"Lowongan asal",inactiveFrom:"Nonaktif sejak",placementId: "ID penempatan",
		event: "Event posting stok",
		remedials: "Jumlah remedial",
		previous: "Nama sebelumnya",
		ended: "Tanggal berakhir",
	}[key] ??
	key;
export function Support({
	user,
	masters,
	dashboard = false,
}: {
	user: User;
	masters: Master[];
	dashboard?: boolean;
}) {
	const visible = Object.keys(workflows).filter((k) =>
		canRead(workflows[k], user.permissions),
	);
	const query = new URLSearchParams(location.search);
	const [linkedJob,setLinkedJob]=useState(""),[kind, setKind] = useState(
			visible.includes(query.get("kind") ?? "")
				? (query.get("kind") ?? visible[0])
				: visible[0],
		),
		[data, setData] = useState<Overview>(),
		[selected, setSelected] = useState<number | null>(
			Number(query.get("record")) || null,
		),
		[detail, setDetail] = useState<Detail>(),
		[statusGroup, setStatusGroup] = useState(""),
		[filter, setFilter] = useState(""),
		[page, setPage] = useState(0),
		[busy, setBusy] = useState(false),
		[error, setError] = useState(""),
		[notice, setNotice] = useState("");
	const origin = useRef<HTMLButtonElement | null>(null);
	const heading = useRef<HTMLHeadingElement>(null);
	useEffect(() => {
		if (detail) heading.current?.focus();
	}, [detail]);
	const reload = () => api<Overview>("support").then(setData);
	useEffect(() => {
		let active = true;
		api<Overview>("support")
			.then((v) => {
				if (active) setData(v);
			})
			.catch((e) => {
				if (active) setError(e.message);
			});
		return () => {
			active = false;
		};
	}, []);
	const row = data?.rows.find((r) => r.id === selected && r.kind === kind);
	useEffect(() => {
		let active = true;
		setDetail(undefined);
		if (row)
			api<Detail>(`support/records/${row.id}`)
				.then((d) => {
					if (active) setDetail(d);
				})
				.catch((e) => {
					if (active) setError(e.message);
				});
		return () => {
			active = false;
		};
	}, [row]);
	if (!data)
		return error ? (
			<p role="alert">
				<ErrorHelp message={error} />
			</p>
		) : (
			<Loading label="Memuat dokumen unit" />
		);
	const flow = workflows[kind];
	if (!flow)
		return <p>Ruang kerja ini memerlukan penugasan SDM, K3 atau gudang.</p>;
	function syncQuery(next: string, id: number | null) {
		if (dashboard) return;
		const url = new URL(location.href);
		url.searchParams.set("kind", next);
		url.searchParams.delete("employee");
		if (id) url.searchParams.set("record", String(id));
		else url.searchParams.delete("record");
		history.replaceState(history.state, "", url);
		window.dispatchEvent(new Event("andira:navigate"));
	}
	const switchKind = (value: string) => {
		syncQuery(value, null);
		setLinkedJob("");setKind(value);
		setStatusGroup("");
		setSelected(null);
		setFilter("");
		setPage(0);
		setNotice("");
		setError("");
	};
	const employee =
		["bpjs","contract"].includes(kind) && query.get("kind") === kind && !selected
			? data.employees.find((e) => String(e.id) === query.get("employee"))
			: undefined;
	const vacancies=data.rows.filter(r=>r.kind==="vacancy");
 const openJobs=vacancies.filter(available);
 const vacancy=vacancies.find(j=>j.id===row?.parent_id);
 const link = kind!=="candidate"?undefined:linkedJob?openJobs.find(j=>String(j.id)===linkedJob):openJobs.length===1?openJobs[0]:undefined;
 const auto={kind,positions:data.positions??[],terms:data.terms??[],jobs:data.jobs??[],vacancies,lots:data.lots??[]};
 const decisions=row?flow.steps.filter(s=>["approve","reject","consider","offer","waitPay","negotiate","acceptPay","counterPay","declinePay","hire"].includes(s.action)&&s.from.includes(row.state)&&user.permissions.includes(s.permission)&&!(blockedForApproval()&&s.action==="approve")):[];
 function blockedForApproval(){return kind==="contract"&&!!row&&!!detail&&!!contractWarning(data?.closedMonths??[],row.day,String(detail.details.end??""));}
 const checkDates = (v: Record<string, string>) =>
		contractWarning(data.closedMonths ?? [], v.effectiveDate ?? v.day, v.end);
	const latest = String(detail?.history.at(-1)?.day ?? row?.day ?? "");
	const blocked =
		kind === "contract" &&
		row &&
		detail &&
		["Diajukan", "Dikembalikan"].includes(row.state)
			? contractWarning(
					data.closedMonths ?? [],
					row.day,
					String(detail.details.end ?? ""),
				)
			: "";
	const defaultDay=onDate("day","Tanggal efektif");
 if(kind==="contract"&&defaultDay.initial&&data.closedMonths?.includes(defaultDay.initial.slice(0,7))){
 const lastClosed=[...data.closedMonths].sort().at(-1);
 if(lastClosed){
 const start=new Date(lastClosed+"-01T00:00:00Z");
 start.setUTCMonth(start.getUTCMonth()+1);
 defaultDay.initial=start.toISOString().slice(0,10);
 }
 }
 const configure = (s: FieldSpec): Field => {
		const picks: Record<string, Option[]> = {
			employee: data.employees.map((e) => [
				String(e.id),
				`${e.number} · ${e.name}`,
			]),
			item: data.items.map((i) => [String(i.id), i.name]),
			center: masters
				.filter((m) => m.active && m.kind === "cost_center")
				.map((m) => [String(m.id), m.name]),
			location: masters
				.filter(
					(m) =>
						m.active &&
						m.kind === "location" &&
						!["KAR", "TRANSIT", "RET-Q", "ULANG"].includes(m.code),
				)
				.map((m) => [String(m.id), m.name]),
			choice: (s.options ?? []).map((v) => [v, v]),
		};
		if(s.type==="batchRef")return {...choose(s.key,s.label,(data.batches??[]).map(b=>[b.reference,b.reference+" · "+b.month_key]),"Opsional. Produksi perlu membuka batch di unit ini jika panen akan dihubungkan."),optional:true};
 if(s.key==="headcount")return {...field(s.key,s.label,"number"),min:1,step:"1"};
 if(s.type==="vacancy"&&link)return {...preset(s.key,s.label,String(link.id)),display:link.title+" · "+link.reference};
		if (s.type === "course" || s.type === "vacancy")
			return choose(
				s.key,
				s.label,
				data.rows
					.filter(
						(r) =>
							r.kind === s.type &&
							(s.type !== "vacancy" || available(r)),
					)
					.map((r) => [String(r.id), `${r.title} · ${r.reference}`]),
				s.type === "course"
					? "HSE → Jadwal pelatihan. Catat pelatihan, lalu kembali ke Peserta dan sertifikasi."
					: "HRD → Kebutuhan tenaga kerja. Ajukan lowongan. Tunggu persetujuan Manajemen sebelum menambah pelamar di Rekrutmen dan pelamar.",
			);
		if(s.key==="grade"){
 const grades=Array.from(new Set(["G1","G2","G3","G4","G5","G6","G7",...(data.terms??[]).map(t=>t.grade),...(data.jobs??[]).map(j=>j.grade),typeof detail?.details.grade==="string"?detail.details.grade:""].filter((g):g is string=>!!g)));
 return choose(s.key,"Golongan (grade)",grades.map(g=>[g,g]));
 }if (s.type && picks[s.type]) {
			const config = choose(
				s.key,
				s.label,
				picks[s.type],
				s.type === "item"
					? "Minta Admin mendaftarkan barang satuan PCS sebagai APD. Cek juga saldo lot di gudang."
					: undefined,
			);
			return employee && s.key === "employeeId"
				? { ...config, initial: String(employee.id) }
				: config;
		}
		if (s.type === "date" || s.type === "optionalDate")
			return {
				...field(s.key, s.label, "date"),
				optional: s.type === "optionalDate",
			};
		return field(
			s.key,
			s.label,
			["integer", "amount", "score", "hours", "quantity"].includes(s.type ?? "")
				? "number"
				: "text",
		);
	};
	async function save(path: string, values: Record<string, unknown>) {
		setBusy(true);
		setError("");
		setNotice("");
		try {
			const result = await api<{ id: number }>(path, "POST", values);
			await reload();
			setStatusGroup("");
			setSelected(result.id);
			syncQuery(kind, result.id);
			setNotice(
				path.endsWith("/consider")?"Catatan dipertimbangkan tersimpan. Dokumen tetap menunggu keputusan.":path.endsWith("/hire")?"Karyawan sudah terdaftar. HRGA dapat melanjutkan ke Kontrak kerja.":path.endsWith("/deactivate")?"Karyawan nonaktif. Riwayat tetap tersimpan.":path.endsWith("/reviseDates")
					? "Tanggal diperbarui. Kontrak dengan nomor yang sama menunggu persetujuan HRD."
					: "Tersimpan"+(values.reference?" · "+values.reference:"")+". Lihat riwayat di detail dokumen.",
			);
			return true;
		} catch (e) {
			const msg = (e as Error).message;
			setError(
				kind !== "contract"
					? msg
					: msg.includes("Referensi sudah")
						? msg +
							" HRGA perlu mencari nomor ini di daftar Kontrak kerja. Buka dokumen asal untuk merevisi tanggal."
						: msg.includes("tanggal akhir PKWT") || msg.includes("akhir PKWT")
							? msg + " HRGA perlu mengisi Berlaku sampai."
							: msg,
			);
			return false;
		} finally {
			setBusy(false);
		}
	}
	const statuses = data.rows.filter((r) => r.kind === kind).map((r) => r.state);
	const activeStatus = statuses.includes(statusGroup) ? statusGroup : "";
	const filtered = data.rows.filter(
		(r) =>
			r.kind === kind &&
			(!activeStatus || r.state === activeStatus) &&
			[r.title, searchText(r.reference), r.employee, r.state]
				.join(" ")
				.toLocaleLowerCase()
				.includes(filter.toLocaleLowerCase()),
	);
	return (
		<>
			{dashboard && (
				<FieldSummary rows={data.rows} employees={data.employees.length} />
			)}
			<section
				id={dashboard ? "regu" : undefined}
				ref={dashboard ? focusSection : undefined}
				tabIndex={dashboard ? -1 : undefined}
				aria-label="Dokumen SDM dan K3"
			>
				{error && (
					<p role="alert">
						<ErrorHelp message={error} />
					</p>
				)}
				{notice && <output>{notice}</output>}
				<fieldset disabled={busy}>
					<label
						hidden={visible.length === 1}
						style={visible.length === 1 ? { display: "none" } : undefined}
					>
						Jenis dokumen{" "}
						<select value={kind} onChange={(e) => switchKind(e.target.value)}>
							{[...new Set(visible.map((k) => workflows[k].group))].map(
								(group) => (
									<optgroup key={group} label={group}>
										{visible
											.filter((k) => workflows[k].group === group)
											.map((k) => (
												<option key={k} value={k}>
													{workflows[k].label}
												</option>
											))}
									</optgroup>
								),
							)}
						</select>
					</label>
					<h2>{dashboard ? "Catatan regu" : flow.label}</h2>
					{employee && (
						<p className="dashboard-scope">
							<strong>{employee.name}</strong>
							{employee.number}
						</p>
					)}
					{user.permissions.includes(flow.create) && (
						<Form
							key={kind + (employee?.id ?? "")+"-"+(link?.id??"")} derive={assist(auto)}
							initialOpen={!!employee||!!linkedJob}
							validate={kind==="ppe"?v=>{
 const lot=auto.lots.find(l=>String(l.item_id)===v.itemId&&String(l.location_id)===v.locationId&&l.lot===v.lot);
 return lot&&Number(v.quantity)>Number(lot.qty)?"APD kurang "+(Number(v.quantity)-Number(lot.qty))+" buah. Tersedia "+Number(lot.qty)+" buah. HSE perlu memilih lot lain atau meminta Gudang memeriksa penerimaan.":"";
 }:kind==="contract"?v=>checkDates(v)||(v.contractType==="PKWT"&&!v.end?"Periksa tanggal mulai dan durasi kontrak.":""):undefined}
 submit={kind==="vacancy"?"Ajukan ke Manajemen":kind==="contract"?"Ajukan ke HRD":kind==="candidate"?"Simpan pelamar":"Simpan"}
							title={`Tambah ${flow.label.toLowerCase().replace(/\b(bpjs|apd|k3)\b/g, (v) => v.toUpperCase())}`}
							fields={[
								{...field("reference", "Nomor referensi"),auto:prefixes[kind]??"SDM"},
								{...defaultDay,label:kind==="contract"?"Tanggal mulai kerja":defaultDay.label,help:kind==="contract"&&defaultDay.initial!==onDate("day","").initial?"Periode bulan berjalan sudah ditutup. Cocokkan tanggal mulai dengan dokumen kerja.":undefined},
								...flow.fields.map(configure),
							]}
							save={(v) => save(`support/${kind}`, v)}
						/>
					)}
					{kind === "leave" && user.permissions.includes("hr.write") && (
						<Form
							title="Atur kuota cuti tahunan"
							fields={[
								configure({
									key: "employeeId",
									label: "Karyawan",
									type: "employee",
								}),
								field("year", "Tahun", "number"),
								field("days", "Kuota (hari)", "number"),
							]}
							save={async (v) => {
								try {
									await api("support/leave/quota", "POST", v);
									setNotice("Kuota cuti tersimpan.");
									return true;
								} catch (e) {
									setError((e as Error).message);
									return false;
								}
							}}
						/>
					)}
					{user.permissions.includes("master") && kind === "ppe" && (
						<Form
							title="Daftarkan barang sebagai APD"
							fields={[
								choose(
									"itemId",
									"Barang satuan PCS",
									masters
										.filter(
											(m) => m.active && m.kind === "item" && m.uom === "PCS",
										)
										.map((m) => [String(m.id), m.name]),
									"Aktifkan atau buat barang dengan satuan PCS di Master data.",
								),
							]}
							save={async (v) => {
								try {
									await api("support/catalog/items", "POST", v);
									await reload();
									setNotice("Barang tersedia untuk penyerahan APD.");
									return true;
								} catch (e) {
									setError((e as Error).message);
									return false;
								}
							}}
						/>
					)}
					<Breakdown
						items={statuses}
						value={activeStatus}
						select={(v) => {
							setStatusGroup(v);
							setPage(0);
						}}
					/>
					<label>
						Cari dokumen{" "}
						<input
							type="search"
							id="cari-sdm"
							value={filter}
							onChange={(e) => {
								setFilter(e.target.value);
								setPage(0);
							}}
						/>
					</label>
					<div className="scroll hr-register">
						<table role="table" aria-label="Daftar dokumen SDM dan K3">
							<thead>
								<tr>
									<th scope="col">Referensi</th>
									<th scope="col">Nama atau kegiatan</th>
									<th scope="col">Tanggal</th>
									<th scope="col">Status</th>
								</tr>
							</thead>
							<tbody>
								{filtered.slice(page * 25, page * 25 + 25).map((r) => (
									<tr key={r.id}>
										<td data-label="Referensi">
											<button
												type="button"
												aria-pressed={r.id === selected}
												onClick={(e) => {
													origin.current = e.currentTarget;
													setSelected(r.id);
													syncQuery(kind, r.id);
													if (selected === r.id) heading.current?.focus();
												}}
											>
												<Reference value={r.reference} />
											</button>
										</td>
										<td data-label="Nama atau kegiatan">{r.employee ?? r.title}{r.kind==="vacancy"&&<div>{capacity(r)}</div>}{r.kind==="candidate"&&<div>{vacancies.find(j=>j.id===r.parent_id)?.title}</div>}</td>
										<td data-label="Tanggal">{r.day}</td>
										<td data-label="Status">
											<span className="state-pill">{r.state}</span>
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
					{!filtered.length && (
						<p>
							Belum ada dokumen yang sesuai.{" "}
							{(filter || activeStatus) && (
								<button
									type="button"
									onClick={() => {
										setFilter("");
										setStatusGroup("");
										setPage(0);
									}}
								>
									Hapus filter
								</button>
							)}
						</p>
					)}
					{filtered.length > 25 && (
						<div>
							<button
								type="button"
								disabled={!page}
								onClick={() => setPage(page - 1)}
							>
								Sebelumnya
							</button>{" "}
							Halaman {page + 1}{" "}
							<button
								type="button"
								disabled={(page + 1) * 25 >= filtered.length}
								onClick={() => setPage(page + 1)}
							>
								Berikutnya
							</button>
						</div>
					)}
					{row && detail?.id === row.id && (
						<section className="record-detail" key={`${row.id}-${row.version}`}>
							<h2 ref={heading} tabIndex={-1}>
								<Reference value={row.reference} />
							</h2>
							<button
								className="return-detail"
								type="button"
								onClick={() => {
									setSelected(null);
									syncQuery(kind, null);
									if (origin.current?.isConnected) origin.current.focus();
									else document.getElementById("cari-sdm")?.focus();
								}}
							>
								Kembali ke daftar dokumen
							</button>
							<p>
								{row.title} · {row.state}
							</p>
							{kind === "contract" && (
								<p>
									Tanggal efektif <strong>{row.day}</strong>
								</p>
							)}
							{blocked && (
								<p role="alert" className="field-error">
									{blocked}{" "}
									{user.permissions.includes("hr.write")
										? "Buka Revisi tanggal kontrak di bawah. Nomor tetap sama."
										: "Minta HRGA merevisi tanggal pada nomor ini. Muat ulang setelah revisi."}
								</p>
							)}
							{kind==="vacancy"&&<div className="next-step"><strong>{capacity(row)}</strong>
 {available(row)&&user.permissions.includes(workflows.candidate.create)&&<button type="button" onClick={()=>{switchKind("candidate");setLinkedJob(String(row.id));requestAnimationFrame(()=>document.querySelector<HTMLElement>(".workspace .action-form input[name=title]")?.focus())}}>Tambah pelamar untuk lowongan ini</button>}
 </div>}
 {kind==="candidate"&&vacancy&&<p>Lowongan · {vacancy.title} · {vacancy.reference} · {capacity(vacancy)}</p>}
 {kind==="candidate"&&row.state==="Negosiasi"&&<p role="status">Menunggu Manajemen → Pelamar. Bandingkan permintaan dengan penawaran. Menolak kenaikan mempertahankan gaji sebelumnya. HRD tetap perlu mencatat jawaban pelamar.</p>}
 {kind==="candidate"&&row.state==="Ditawari"&&<p role="status">HRD · Sampaikan penawaran {money(String(detail.details.offeredSalary))} per bulan kepada pelamar. Pilih Terima sebagai karyawan hanya setelah pelamar setuju. Jika meminta kenaikan, pilih Negosiasi gaji.</p>}
 {kind==="candidate"&&row.state==="Diterima"&&<p>Nomor karyawan sudah terbit. HRGA dapat memilih {row.employee} di Kontrak kerja.</p>}
 <dl><div>
									<dt>Kode asli</dt>
									<dd>{row.reference}</dd>
								</div>
								{Object.entries(detail.details)
									.filter(
										([k, v]) =>
											v != null && !["title", "employeeId","requestedBy"].includes(k),
									)
									.map(([k, v]) => (
										<div key={k}>
											<dt>{label(k)}</dt>
											<dd>
												{["salary","offeredSalary","requestedSalary","agreedSalary","counterSalary"].includes(k)?money(String(v)):k==="contractType"?contractTypes[String(v)]:k==="parentId"?data.rows.find(x=>x.id===Number(v))?.reference??v:k==="positionId"?data.jobs?.find(j=>j.id===Number(v))?.reference??v:<Reference value={v} />}
											</dd>
										</div>
									))}
							</dl>
							{kind === "contract" && latest && (
								<p className="form-note">
									Riwayat terakhir{" "}
									<strong>{latest.split("-").reverse().join("/")}</strong>.
									Tanggal tindakan adalah tanggal kamu memproses dokumen.
									Periksa tanggal yang terisi sebelum menyimpan. Untuk mengubah
									awal masa kerja, gunakan akun HRGA dan pilih Revisi tanggal
									kontrak sebelum persetujuan HRD.
								</p>
							)}
							{decisions.length>1&&<Form key={row.id+"-"+row.version} title={row.state==="Negosiasi"?"Tinjau negosiasi gaji":kind==="candidate"?"Keputusan pelamar":"Tinjau pengajuan"} submit="Simpan keputusan"
 fields={[{...onDate("day","Tanggal tindakan"),initial:[onDate("day","").initial??"",latest].sort().pop()},choose("decision","Keputusan",decisions.map(s=>[s.action,s.action==="consider"?"Dipertimbangkan · tetap "+row.state:s.action==="reject"?(s.to==="Ditolak"?"Tolak pelamar":"Kembalikan untuk revisi"):actionLabels[s.action]]))]}
 derive={(v,fields)=>{
 const step=decisions.find(x=>x.action===v.decision);
 if(!step)return fields;
 const values:Record<string,string>={approve:"Setuju",consider:"Dipertimbangkan",reject:step.to==="Ditolak"?"Ditolak":"Perlu revisi",offer:"Sesuai penawaran lowongan",hire:"Penawaran diterima pelamar",negotiate:"Permintaan kenaikan dari pelamar",waitPay:"Menunggu jawaban pelamar",acceptPay:"Permintaan disetujui",counterPay:"Penawaran balik Manajemen",declinePay:"Kenaikan ditolak"};
 return [...fields,...step.fields.filter(f=>["requestedSalary","counterSalary"].includes(f.key)).map(f=>({...configure(f),min:0.01,depends:step.action,help:step.action==="negotiate"?"Isi gaji pokok bulanan yang diminta pelamar. Manajemen meninjau sebelum HRD bisa menerima pelamar.":"Isi nilai di atas penawaran saat ini dan di bawah permintaan pelamar."})),
 ...(step.action==="hire"?[preset("number","Nomor karyawan","KRY-"+String(row.id).padStart(6,"0"))]:[]),
 ...(step.action==="offer"&&vacancy?[{...preset("offeredSalary","Gaji yang ditawarkan per bulan (Rp)",String(vacancy.salary),vacancy.title),display:money(String(vacancy.salary))}]:[]),
 {...field("actionNote","Catatan tindakan"),depends:step.action,initial:values[step.action],choices:step.action==="reject"?["Dokumen tidak lengkap","Data tidak sesuai","Perlu pemeriksaan ulang"]:step.action==="consider"?["Menunggu dokumen","Menunggu konfirmasi"]:["Sesuai hasil pemeriksaan","Dokumen lengkap"]}];
 }}
 validate={v=>historyWarning(v.day,latest)||(v.decision==="offer"&&!!vacancy&&!available(vacancy)?"Lowongan sudah penuh atau ditutup. Pilih keputusan lain.":"")}
 save={v=>save("support/records/"+row.id+"/"+v.decision,{...v,version:row.version})}/>}
 {flow.steps
 .filter(
									(s) =>
										s.from.includes(row.state) && !(decisions.length>1&&decisions.includes(s))&&
(!["amend", "withdraw"].includes(s.action) ||
											row.created_by === user.id) &&
										!(
											blocked &&
											["approve", "amend", "resubmit"].includes(s.action)
										) &&
										user.permissions.includes(s.permission),
								)
								.map((s) => (
									<Form
										key={s.action}
 derive={assist({...auto,action:s.action,employeeId:Number(detail.details.employeeId),fixedType:s.action==="reviseDates"?String(detail.details.contractType):undefined,start:row.day,oldEnd:String(detail.details.end??"")})}
										initialOpen={s.action === "reviseDates" && !!blocked}
										validate={(v) => {
											const issue = historyWarning(v.day, latest);
											if (issue) return issue;
											if (s.action === "reviseDates") return checkDates(v);
											if (
												kind === "contract" &&
												(s.action === "resubmit" || s.action === "amend")
											)
												return checkDates({ ...v, day: row.day });
											if (
												kind === "contract" &&
												s.action === "end" &&
												(v.day < row.day ||
													(detail.details.end &&
														v.day > String(detail.details.end)))
											)
												return "HRD perlu memilih Tanggal tindakan dalam masa kontrak.";
											return "";
										}}
										submit={
											s.action === "reviseDates"
												? "Simpan revisi dan ajukan ke HRD"
												: s.action === "amend"
													? "Simpan perubahan untuk ditinjau"
													: "Simpan"
										}
										title={
											kind === "candidate" && s.action === "reject"
												? "Tolak pelamar"
												: kind === "contract" && s.action === "end"
													? "Akhiri kontrak"
													: actionLabels[s.action]
										}
										fields={[
											{
												...onDate("day", "Tanggal tindakan"),
												initial: [onDate("day", "").initial ?? "", latest]
													.sort()
													.pop(),
											},
											{...field("actionNote","Catatan tindakan"),initial:s.action==="hire"?"Penawaran diterima pelamar":undefined,choices:s.action==="hire"?["Pelamar menyetujui syarat kerja"]:undefined},
											...s.fields.map((f) =>
												s.action==="hire"&&f.key==="number"?preset("number","Nomor karyawan","KRY-"+String(row.id).padStart(6,"0")):s.action === "reviseDates" ? {
															...configure(f),
															initial:
																f.key === "effectiveDate"
																	? row.day
																	: String(detail.details.end ?? ""),
															optional:
																f.key === "end" &&
																detail.details.contractType !== "PKWT",
														}
													: s.action === "resubmit" || s.action === "amend"
														? {
																...configure(f),
																initial: String(
																	f.key === "title"
																		? row.title
																		: (detail.details[f.key] ?? ""),
																),
															}
														: configure(f),
											),
										]}
										save={(v) =>
											save(`support/records/${row.id}/${s.action}`, {
												...v,
												version: row.version,
											})
										}
									/>
								))}
							<Table
								title="Riwayat dokumen"
								rows={detail.history.map((h) => {
									if(kind==="candidate"){
 const info=typeof h.details==="string"?JSON.parse(h.details):h.details;
 const pay=info?.agreedSalary??info?.offeredSalary??info?.requestedSalary;
 if(pay)return {...h,note:actionLabels[String(h.action)]+" · "+money(String(pay))+" · "+h.note};
 }
 if (h.action !== "reviseDates") return h;
									const d =
										typeof h.details === "string"
											? JSON.parse(h.details)
											: h.details;
									return {
										...h,
										note:
											"Revisi tanggal " +
											d.previousStart +
											" – " +
											(d.previousEnd || "tanpa akhir") +
											" → " +
											d.effectiveDate +
											" – " +
											(d.end || "tanpa akhir") +
											". " +
											h.note,
									};
								})}
								columns={[
									["version", "Versi"],
									["day", "Tanggal"],
									["state", "Status"],
									["actor", "Petugas"],
									["note", "Catatan"],
								]}
							/>
						</section>
					)}
				</fieldset>
			</section>
		</>
	);
}
