import type { LedgerRow } from './LedgerRow';

/** A ledger table line that did not parse, where it sits. */
export interface UnreadableLine {
	readonly path: string;
	/** 1-based line of the note. */
	readonly line: number;
	readonly text: string;
}

export interface LedgerRepairPlan {
	/** The unreadable lines that are safe to remove: every fragment of each has a readable twin (`planLedgerRepair`). */
	readonly removable: readonly UnreadableLine[];
	/** The unreadable lines that stay, for the user to fix. */
	readonly kept: readonly UnreadableLine[];
	/** How many lines are removable in each note, in the order the notes first appear. */
	readonly perNote: readonly { readonly path: string; readonly count: number }[];
}

const HABITICA_ID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const DATE = /\d{4}-\d{2}-\d{2}/;

/**
 * What "Repair the ledger" would remove (perf-improvements S1, L10). Several devices appended the same rows
 * to one month note and Obsidian Sync merged them as text: a date grew a digit (`2026-12-099`), or two rows
 * fused on one line. A line goes only when it holds nothing the readable ledger lacks: it holds at least
 * one Habitica id, and each id's fragment (the cells from that id up to the next id or the end of the line)
 * has a readable twin in `rows`, every note. A twin has the same id, is dated on the first `YYYY-MM-DD` the
 * line holds, its `kind`, `skill` (an empty cell when it has none) and `xp` all appear among the fragment's
 * cells, and its `source` does, followed by its `n`. A fragment without a source cell has no twin. Every other line stays: it may be the
 * only record of a streak bonus, a revert or a skill.
 */
export function planLedgerRepair(rows: readonly LedgerRow[], unreadable: readonly UnreadableLine[]): LedgerRepairPlan {
	const byIdAndDate = new Map<string, LedgerRow[]>();
	for (const row of rows) {
		const key = `${row.date}|${row.habiticaId.toLowerCase()}`;
		byIdAndDate.set(key, [...(byIdAndDate.get(key) ?? []), row]);
	}
	const removable: UnreadableLine[] = [];
	const kept: UnreadableLine[] = [];
	for (const line of unreadable) (isCovered(line.text, byIdAndDate) ? removable : kept).push(line);

	const counts = new Map<string, number>();
	for (const line of removable) counts.set(line.path, (counts.get(line.path) ?? 0) + 1);
	return { removable, kept, perNote: [...counts].map(([path, count]) => ({ path, count })) };
}

function isCovered(text: string, rows: ReadonlyMap<string, readonly LedgerRow[]>): boolean {
	const date = DATE.exec(text)?.[0];
	const fragments = fragmentsOf(text);
	if (date === undefined || fragments.length === 0) return false;
	return fragments.every(({ id, cells }) => (rows.get(`${date}|${id}`) ?? []).some((row) => isTwin(row, cells)));
}

/** The cells of the line, from each Habitica id up to the next id; the cells before the first id belong to none. */
function fragmentsOf(text: string): { readonly id: string; readonly cells: readonly string[] }[] {
	const cells = text.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());
	const fragments: { id: string; cells: string[] }[] = [];
	for (const cell of cells) {
		const id = HABITICA_ID.exec(cell)?.[0];
		if (id !== undefined) fragments.push({ id: id.toLowerCase(), cells: [] });
		fragments[fragments.length - 1]?.cells.push(cell);
	}
	return fragments;
}

function isTwin(row: LedgerRow, cells: readonly string[]): boolean {
	// `n` sits right after the source: a daily undone and done again the same day writes n 1, then n 2.
	const counted = cells.some((cell, index) => cell === row.source && cells[index + 1] === String(row.n));
	return counted && [row.kind, row.skill ?? '', String(row.xp)].every((value) => cells.includes(value));
}
