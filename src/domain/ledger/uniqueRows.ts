import type { LedgerRow } from './LedgerRow';

/**
 * Which state change of a task a row belongs to; the rows of one change share it, one per skill.
 * A to-do's `n` grows over its whole history, so its task, source and `n` name the change whatever
 * the date: in the notes of before the server, a second row with them came from a device that missed rows
 * (ledger-repeats S7). A daily's `n` restarts every day, so its date counts.
 */
function transitionKey(row: LedgerRow): string {
	const key = `${row.habiticaId}|${row.source}|${row.n}`;
	return row.kind === 'todo' ? key : `${key}|${row.date}`;
}

/** The rows of the ledger without repeats of the same change and skill; the first of each stays. */
export function uniqueRows(rows: readonly LedgerRow[]): LedgerRow[] {
	const seen = new Set<string>();
	return rows.filter((row) => {
		const key = `${transitionKey(row)}|${row.skill ?? ''}`;
		if (seen.has(key)) return false;
		seen.add(key);
		return true;
	});
}
