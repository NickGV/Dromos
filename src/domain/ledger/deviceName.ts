/** What kind of device writes the ledger; each one keeps its own month notes (perf-improvements S1). */
export type LedgerDeviceKind = 'desktop' | 'phone' | 'tablet';

const BASE36 = '0123456789abcdefghijklmnopqrstuvwxyz';
const DEVICE_NAME = /^(desktop|phone|tablet)-[0-9a-z]{4}$/;

/** A device's name for its ledger notes: its kind and four base36 characters, for example `phone-k3x9`. */
export function ledgerDeviceName(kind: LedgerDeviceKind, random: () => number): string {
	let suffix = '';
	for (let index = 0; index < 4; index += 1) suffix += BASE36[Math.min(BASE36.length - 1, Math.floor(random() * BASE36.length))];
	return `${kind}-${suffix}`;
}

/** True for a name `ledgerDeviceName` makes. */
export function isLedgerDeviceName(value: unknown): value is string {
	return typeof value === 'string' && DEVICE_NAME.test(value);
}
