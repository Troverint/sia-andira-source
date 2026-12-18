// Only these seeded identities can be offered for a demonstration.
export const demoRoles = [
	"hrd",
	"hrga",
	"hse",
	"mandor",
	"finance",
	"manajer",
	"pengadaan",
	"gudang",
	"produksi",
	"qc",
	"sales",
	"treasury",
	"akuntansi",
	"auditor",
	"admin",
] as const;
export type DemoRole = (typeof demoRoles)[number];
export type DemoDirectory = {
	roles: DemoRole[];
	unitCount: number;
	shared?: boolean;
};
