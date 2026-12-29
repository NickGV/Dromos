import type { RefusedWrite, WaitingWrite, WriteQueue } from '../../src/ports';

/** The writes a device keeps, in memory. */
export class InMemoryWriteQueue implements WriteQueue {
	entries: readonly WaitingWrite[] = [];
	told: readonly RefusedWrite[] = [];

	waiting(account: string): readonly WaitingWrite[] {
		return this.entries.filter((entry) => entry.account === account);
	}

	add(entry: WaitingWrite): void {
		this.entries = [...this.entries, entry];
	}

	replace(key: string, entry: WaitingWrite): void {
		this.entries = this.entries.map((other) => (other.key === key ? entry : other));
	}

	remove(key: string): void {
		this.entries = this.entries.filter((entry) => entry.key !== key);
	}

	refuse(refused: RefusedWrite): void {
		this.told = [...this.told, refused];
	}

	takeRefused(account: string): readonly RefusedWrite[] {
		const own = this.told.filter((refused) => refused.account === account);
		this.told = this.told.filter((refused) => refused.account !== account);
		return own;
	}
}
