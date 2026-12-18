import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex } from "@noble/hashes/utils";
export const digest = (value: string) => bytesToHex(sha256(value));
export const randomUUID = () => crypto.randomUUID();
export const createHash = (name: string) => {
	if (name !== "sha256") throw Error("Unsupported algorithm");
	return { update: (value: string) => ({ digest: () => digest(value) }) };
};
