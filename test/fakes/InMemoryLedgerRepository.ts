import type { LedgerRow } from '../../src/domain';
import type { LedgerLoadResult, LedgerRepository, UnreadableLedgerEvent } from '../../src/ports';

/** Ledger held in memory. `appended` keeps each batch, so a test can see what one sync wrote. */
export class InMemoryLedgerRepository implements LedgerRepository {
	readonly appended: (readonly LedgerRow[])[] = [];
	/** Each batch `removeUnreadable` was asked to remove. */
	readonly removed: (readonly UnreadableLedgerEvent[])[] = [];
	/** Makes `readAll` reject. */
	failReadWith: Error | null = null;
	/** Makes `append` reject; the rows already there stay readable. */
	failAppendWith: Error | null = null;

	constructor(
		private rows: readonly LedgerRow[] = [],
		private unreadable: readonly UnreadableLedgerEvent[] = [],
	) {}

	readAll(): Promise<LedgerLoadResult> {
		if (this.failReadWith) return Promise.reject(this.failReadWith);
		return Promise.resolve({ rows: this.rows, unreadable: this.unreadable });
	}

	append(rows: readonly LedgerRow[]): Promise<void> {
		if (this.failAppendWith) return Promise.reject(this.failAppendWith);
		this.appended.push(rows);
		this.rows = [...this.rows, ...rows];
		return Promise.resolve();
	}

	removeUnreadable(lines: readonly UnreadableLedgerEvent[]): Promise<number> {
		if (lines.length === 0) return Promise.resolve(0);
		this.removed.push(lines);
		const gone = new Set(lines.map((line) => `${line.path}|${line.text}`));
		const before = this.unreadable.length;
		this.unreadable = this.unreadable.filter((line) => !gone.has(`${line.path}|${line.text}`));
		return Promise.resolve(before - this.unreadable.length);
	}
}
