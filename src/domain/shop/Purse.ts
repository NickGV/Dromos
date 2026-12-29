/** What a row of the purse records (M10 S3, ADR-019): a purchase, or the gold bonus of a level. */
export type PurseKind = 'purchase' | 'bonus';

/**
 * One row of the purse, `<Dromos folder>/Purse.md`, which only Dromos writes and only once Habitica
 * confirmed: a purchase (its price as negative gold, with the offer's `id` when it was one of
 * Esdras's offers) or a level's bonus (with its level).
 */
export interface PurseEntry {
	/** Local date as `YYYY-MM-DD`. */
	readonly date: string;
	readonly kind: PurseKind;
	/** The reward or offer bought, or the level a bonus paid ("Level 3"). */
	readonly what: string;
	/** Signed: a purchase is negative, a bonus positive. */
	readonly gold: number;
	/** The level a bonus paid; `null` on a purchase. */
	readonly level: number | null;
	/** The `id` of the offer a purchase bought; `null` otherwise. */
	readonly offer: string | null;
}

/** The gold of a new level when the rules note does not set `goldPerLevel`. */
export const DEFAULT_GOLD_PER_LEVEL = 10;

/** The last `count` purchases of the purse, newest first; a later row of the same day counts as newer. */
export function lastPurchases(entries: readonly PurseEntry[], count: number): PurseEntry[] {
	return entries
		.map((entry, index) => ({ entry, index }))
		.filter(({ entry }) => entry.kind === 'purchase')
		.sort((left, right) => right.entry.date.localeCompare(left.entry.date) || right.index - left.index)
		.slice(0, count)
		.map(({ entry }) => entry);
}
