import type { LedgerRow, PurseEntry } from '../../src/domain';
import type { GameCopy } from '../../src/ports';

/** The copy of the game in the notes, held in memory: it records what it is given. */
export class InMemoryGameCopy implements GameCopy {
	rows: readonly LedgerRow[] = [];
	entries: readonly PurseEntry[] = [];
	/** How many times the rows were written. */
	copies = 0;
	/** Rejects the writes while it is set. */
	failure: Error | null = null;

	constructor(public firstMonth: string | null = null) {}

	firstLedgerMonth(): string | null {
		return this.firstMonth;
	}

	addRows(rows: readonly LedgerRow[]): Promise<void> {
		if (this.failure) return Promise.reject(this.failure);
		this.copies += 1;
		this.rows = rows;
		return Promise.resolve();
	}

	addEntries(entries: readonly PurseEntry[]): Promise<void> {
		if (this.failure) return Promise.reject(this.failure);
		this.entries = entries;
		return Promise.resolve();
	}
}
