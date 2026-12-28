import type { WeeklyLetter } from '../domain';

/** The weekly letters Esdras writes (Dromos ADR-024), read only. */
export interface LetterRepository {
	/** The letter of the newest week, or `null` while there is none, or while it has no text yet. */
	newest(): Promise<WeeklyLetter | null>;
}
