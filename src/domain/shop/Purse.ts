/** What a row of the purse records (M10 S3, ADR-019): a purchase, or the gold bonus of a level. */
export type PurseKind = 'purchase' | 'bonus';

/** Why gold moved (M14 H3 S18): what the purse of the notes records, and what only the server keeps. */
export type GoldMovementKind = PurseKind | 'task' | 'streak' | 'habit' | 'opening';

/** One movement of the gold, in or out. */
export interface GoldMovement {
	/** Local date as `YYYY-MM-DD`. */
	readonly date: string;
	readonly kind: GoldMovementKind;
	/** The reward or offer bought, the task, the habit, or the level a bonus paid ("Level 3"). */
	readonly what: string;
	/** Signed: what was spent, lost or taken back is negative. */
	readonly gold: number;
	/** The level a bonus paid; `null` on any other. */
	readonly level: number | null;
}

/**
 * One row of the purse, `<Dromos folder>/Purse.md`, or of the
 * purse of the server: a purchase (its price as negative gold, with the offer's `id` when it was one of
 * Esdras's offers) or a level's bonus (with its level).
 */
export interface PurseEntry extends GoldMovement {
	readonly kind: PurseKind;
	/** The `id` of the offer a purchase bought; `null` otherwise. */
	readonly offer: string | null;
}

/** The gold of a new level when the rules note does not set `goldPerLevel`. */
export const DEFAULT_GOLD_PER_LEVEL = 10;

/** The last `count` purchases of the purse, newest first. */
export function lastPurchases(entries: readonly PurseEntry[], count: number): PurseEntry[] {
	return lastMovements(entries.filter(({ kind }) => kind === 'purchase'), count);
}

/** The last `count` movements, newest first; a later one of the same day counts as newer. */
export function lastMovements<T extends GoldMovement>(movements: readonly T[], count: number): T[] {
	return movements
		.map((entry, index) => ({ entry, index }))
		.sort((left, right) => right.entry.date.localeCompare(left.entry.date) || right.index - left.index)
		.slice(0, count)
		.map(({ entry }) => entry);
}
