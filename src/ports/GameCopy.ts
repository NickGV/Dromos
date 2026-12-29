import type { LedgerRow, PurseEntry } from '../domain';

/**
 * The copy of the game in the notes of the vault (H3 S14), for who reads the notes and not the server. It only adds
 * what a note lacks: it never edits nor removes a row, and never touches a ledger note of before the server.
 */
export interface GameCopy {
	/** The month, `YYYY-MM`, of the first ledger note of before the server; `null` when there is none. */
	firstLedgerMonth(): string | null;
	/** Adds to the server's note of each month, `YYYY-MM.server.md`, the rows it lacks. */
	addRows(rows: readonly LedgerRow[]): Promise<void>;
	/** Adds to `Purse.md` the entries it lacks. */
	addEntries(entries: readonly PurseEntry[]): Promise<void>;
}
