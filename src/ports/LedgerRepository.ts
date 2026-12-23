import type { LedgerRow } from '../domain';

/** A table row that did not parse, shown as an unreadable event. */
export interface UnreadableLedgerEvent {
	readonly path: string;
	/** 1-based line of the note. */
	readonly line: number;
	readonly text: string;
}

export interface LedgerLoadResult {
	/**
	 * Every row of every ledger note, in the order of `compareLedgerNotes`: by month, the old shared
	 * `YYYY-MM.md` first, then each device's note by name. Rows keep the order of their note.
	 */
	readonly rows: readonly LedgerRow[];
	readonly unreadable: readonly UnreadableLedgerEvent[];
}

/**
 * The ledger stored in the vault under `Dromos/Ledger/`: one note per month and device,
 * `YYYY-MM.<device>.md`, read together as one table. The old shared `YYYY-MM.md` is read and never written.
 */
export interface LedgerRepository {
	readAll(): Promise<LedgerLoadResult>;

	/**
	 * Appends rows to the note of this device for the month of each row, creating the note when it
	 * does not exist; no other note is written. No row is edited; the only rows it removes are exact
	 * repeats of an earlier row in the note it writes, keeping the first copy (ledger-repeats).
	 */
	append(rows: readonly LedgerRow[]): Promise<void>;

	/**
	 * Removes these unreadable lines, which the user confirmed, and answers how many it removed. Each is found
	 * by its text and checked again as the note is written: it goes only while it is still unreadable and the
	 * ledger, as it is then, still holds a readable twin for every row in it (`planLedgerRepair`). It never
	 * touches a readable row, the frontmatter or the prose.
	 */
	removeUnreadable(lines: readonly UnreadableLedgerEvent[]): Promise<number>;
}
