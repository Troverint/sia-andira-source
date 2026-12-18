import { linkDoc, type CellRow } from "./workspace-api";
export function focusSection(el: HTMLElement | null) {
	if (el?.id && location.hash === "#" + el.id) {
		el.focus({ preventScroll: true });
		el.scrollIntoView({ block: "start" });
	}
}
export function journalLink(r: CellRow) {
	if (r.correction_id && r.correction_run_id)
		return "/workspace?view=payroll&runId="+r.correction_run_id+"#koreksi-"+r.correction_id;
	if (r.settlement_id)
		return "/workspace?view=finance&settlementId="+r.settlement_id+(r.bank_tx_id?"&bankTxId="+r.bank_tx_id:"")+"#rekonsiliasi";
	if (r.hr_issue_id)
		return "/workspace?view=support&kind=ppe&record=" + r.hr_issue_id;
	if (r.purchase_id)
		return "/workspace?view=purchase&purchaseId=" + r.purchase_id;
	if (r.payroll_id) return "/workspace?view=payroll&runId=" + r.payroll_id;
	if (r.bank_tx_id)
		return "/workspace?view=finance&bankTxId=" + r.bank_tx_id + "#rekonsiliasi";
	if (r.sale_id) return "/workspace?view=sales&event=" + r.sale_id;
	if (r.production_id)
		return "/workspace?view=production&event=" + r.production_id;
	return r.document_id ? linkDoc(String(r.document_id)) : undefined;
}
