import {ErrorHelp} from "../../app/ErrorHelp";
import { Reference } from "../../app/References";
import { Loading } from "../../app/Loading";
import { useState, useEffect } from "react";
import { api } from "../../app/workspace-api";
import { Form, field } from "../m3/Operations";
import { workflows } from "../../../../../shared/hr-workflows";
type Data = {
	displayName: string;
	email: string;
	role: string;
	unit: string;
	operations: { href: string; label: string; reference: string }[];
	pending: {
		id: number;
		kind: string;
		reference: string;
		state: string;
	}[];
};
function TaskList({
	data,
	summary = false,
}: {
	data: Data;
	summary?: boolean;
}) {
	return (
		<section className="task-panel">
			<h2>Dokumen yang menunggu tindakan</h2>
			{data.pending.length || data.operations.length ? (
				<ul>
					{(summary ? data.operations.slice(0, 4) : data.operations).map(
						(r) => (
							<li key={r.href + r.label}>
								<a href={r.href}>
									<span className="task-name">{r.label}</span>
									<span className="task-ref">
										<Reference value={r.reference} />
									</span>
								</a>
							</li>
						),
					)}
					{(summary ? data.pending.slice(0, 4) : data.pending).map((r) => (
						<li key={r.id}>
							<a href={`/workspace?view=support&kind=${r.kind}&record=${r.id}`}>
								<span className="task-name">{workflows[r.kind].label}</span>
								<span className="task-ref">
									<Reference value={r.reference} />
								</span>
							</a>{" "}
							<span className="task-status">{r.state}</span>
						</li>
					))}
				</ul>
			) : (
				<p>Tidak ada dokumen yang menunggu tindakan Anda.</p>
			)}
			{summary && (data.pending.length > 4 || data.operations.length > 4) && (
				<a href="/workspace?view=profile">Lihat seluruh tugas</a>
			)}
		</section>
	);
}
export function Profile({ summary = false }: { summary?: boolean }) {
	const [data, setData] = useState<Data>(),
		[error, setError] = useState(""),
		[notice, setNotice] = useState("");
	useEffect(() => {
		let active = true;
		api<Data>("profile")
			.then((d) => {
				if (active) setData(d);
			})
			.catch((e) => {
				if (active) setError(e.message);
			});
		return () => {
			active = false;
		};
	}, []);
	if (summary)
		return data ? (
			<TaskList data={data} summary />
		) : error ? (
			<p role="alert"><ErrorHelp message={error} /></p>
		) : (
			<Loading label="Memuat ringkasan tugas" />
		);
	return (
		<section>
			{error && <p role="alert"><ErrorHelp message={error} /></p>}
			{notice && <output>{notice}</output>}
			{data ? (
				<>
					<h2>{data.displayName}</h2>
					<p>
						{data.email} · {data.role} · {data.unit}
					</p>
					<Form
						title="Ubah nama tampilan"
						fields={[
							{
								...field("displayName", "Nama tampilan"),
								initial: data.displayName,
							},
						]}
						save={async (v) => {
							try {
								await api("profile", "POST", v);
								setData({ ...data, displayName: v.displayName });
								setNotice("Nama tampilan tersimpan.");
								return true;
							} catch (e) {
								setError((e as Error).message);
								return false;
							}
						}}
					/>
					<TaskList data={data} />
				</>
			) : (
				!error && <Loading label="Memuat profil" />
			)}
		</section>
	);
}
