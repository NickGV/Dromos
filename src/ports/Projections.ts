import type { StatId } from '../domain';

/** The fields of `Character.md` that Dromos copies from the server. The rest of the note is not Dromos's. */
export interface CharacterProjection {
	readonly level: number;
	readonly totalXp: number;
	/** XP the current level asks for, as the note has always shown it. */
	readonly xpToNext: number;
	readonly stats: Readonly<Record<StatId, number>>;
	/**
	 * Local date as `YYYY-MM-DD` of the first thing done, for a note without one; `null` when nothing was.
	 */
	readonly gameStart: string | null;
	/** ISO date-time of the copy that wrote this; `null` leaves the field as it is. */
	readonly lastSync: string | null;
}

/** Outcome of writing a projection. `ahead`: the note holds more progress than the projection and was left as it is. */
export type ProjectionSaveResult = 'saved' | 'unchanged' | 'missing' | 'ahead';

/** The fields of a skill note that Dromos derives; `requirements`, ranks and text are never touched. */
export interface SkillProjection {
	readonly unlocked: boolean;
	readonly unlockedOn: string | null;
	readonly level: number;
	readonly xp: number;
	/** `null` while the skill is locked. */
	readonly xpToNext: number | null;
}
