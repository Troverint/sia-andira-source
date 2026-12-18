import steps from "../../../../shared/role-steps.json";
import { pageFor, urlOf } from "./role-pages";

export function RoleSteps({ role }: { role: string }) {
	const tasks = (steps as Record<string, string[][]>)[role];
	if (!tasks?.length) return null;
 const destinations = new Map(pageFor(role).groups.flatMap(group =>
  group.entries.map(entry=>[entry.label,urlOf(entry)] as const)
 ));
	return (
		<details className="role-flow">
			<summary>Panduan tugas {pageFor(role).name}</summary>
			{tasks.map(([menu, input, action, result]) => (
				<section key={menu}>
					<h2>{destinations.has(menu)?<a href={destinations.get(menu)}>{menu}</a>:menu}</h2>
					<dl>
						<div><dt>Input</dt><dd>{input}</dd></div>
						<div><dt>Proses</dt><dd>{action}</dd></div>
						<div><dt>Hasil dan tindak lanjut</dt><dd>{result}</dd></div>
					</dl>
				</section>
			))}
		</details>
	);
}
