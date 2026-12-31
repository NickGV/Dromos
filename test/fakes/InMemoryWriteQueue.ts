import type { DoneWrite, RefusedWrite, WaitingWrite, WriteQueue } from '../../src/ports';

/** The writes a device keeps, in memory. */
export class InMemoryWriteQueue implements WriteQueue {
	entries: readonly WaitingWrite[] = [];
	told: readonly RefusedWrite[] = [];
	settled: readonly DoneWrite[] = [];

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

	settle(key: string, version: number): void {
		const entry = this.entries.find((each) => each.key === key);
		this.remove(key);
		if (entry) this.settled = [...this.settled, { account: entry.account, write: entry.write, version }];
	}

	done(account: string): readonly DoneWrite[] {
		return this.settled.filter((done) => done.account === account);
	}

	forget(account: string, version: number): void {
		this.settled = this.settled.filter((done) => done.account !== account || done.version > version);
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
