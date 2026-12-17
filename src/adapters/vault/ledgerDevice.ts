import { isLedgerDeviceName, ledgerDeviceName, type LedgerDeviceKind } from '../../domain';
import type { DeviceStore } from '../../ports';

const KEY = 'ledger.device';

/**
 * This device's name for its ledger notes (perf-improvements S1). It is made on the first ask, which is
 * the first ledger write, and kept in the device store: never in `data.json` nor a note, since Sync would
 * give every device the same name and they would write the same note again.
 */
export class LedgerDevice {
	private cached: string | null = null;

	constructor(
		private readonly store: DeviceStore,
		private readonly kind: () => LedgerDeviceKind,
		private readonly random: () => number,
	) {}

	name(): string {
		if (this.cached !== null) return this.cached;
		const stored = this.store.read(KEY);
		if (isLedgerDeviceName(stored)) return (this.cached = stored);
		const made = ledgerDeviceName(this.kind(), this.random);
		this.store.write(KEY, made);
		return (this.cached = made);
	}
}
