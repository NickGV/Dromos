import type { LedgerRow } from './LedgerRow';

/** A ledger table line that did not parse, where it sits. */
export interface UnreadableLine {
	readonly path: string;
	/** 1-based line of the note. */
	readonly line: number;
	readonly text: string;
}

export interface LedgerRepairPlan {
	/** The unreadable lines that are safe to remove: each one only repeats rows the ledger already reads. */
	readonly removable: readonly UnreadableLine[];
	/** The unreadable lines that stay, for the user to fix. */
	readonly kept: readonly UnreadableLine[];
	/** How many lines are removable in each note, in the order the notes first appear. */
	readonly perNote: readonly { readonly path: string; readonly count: number }[];
}

const HABITICA_ID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const DATE = /\d{4}-\d{2}-\d{2}/;

/**
 * What "Repair the ledger" would remove (perf-improvements S1). Several devices appended the same rows
 * to one month note and Obsidian Sync merged them as text: a date grew a digit (`2026-12-099`), or two rows
 * fused on one line. Such a line is removable only when it holds at least one Habitica id, and every id it
 * holds has a readable row in the ledger (`rows`, every note) dated on the first `YYYY-MM-DD` the line holds:
 * the line then says what the ledger already says. A line with no id, no date, or an id without that row
 * stays, because it may be the only record of something.
 */
export function planLedgerRepair(rows: readonly LedgerRow[], unreadable: readonly UnreadableLine[]): LedgerRepairPlan {
	const known = new Set(rows.map((row) => `${row.date}|${row.habiticaId.toLowerCase()}`));
	const removable: UnreadableLine[] = [];
	const kept: UnreadableLine[] = [];
	for (const line of unreadable) (isCovered(line.text, known) ? removable : kept).push(line);

	const counts = new Map<string, number>();
	for (const line of removable) counts.set(line.path, (counts.get(line.path) ?? 0) + 1);
	return { removable, kept, perNote: [...counts].map(([path, count]) => ({ path, count })) };
}

function isCovered(text: string, known: ReadonlySet<string>): boolean {
	const date = DATE.exec(text)?.[0];
	const ids = new Set((text.match(HABITICA_ID) ?? []).map((id) => id.toLowerCase()));
	if (date === undefined || ids.size === 0) return false;
	return [...ids].every((id) => known.has(`${date}|${id}`));
}
