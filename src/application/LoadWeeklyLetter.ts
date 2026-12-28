import type { WeeklyLetter } from '../domain';
import type { LetterRepository } from '../ports';

export interface LoadWeeklyLetterDeps {
	readonly letters: LetterRepository;
}

/**
 * Reads the letter at the foot of "Your week" (weekly-letter S6) when home opens and after each sync,
 * as the week is. A letter that cannot be read counts as none; it never rejects.
 */
export class LoadWeeklyLetter {
	constructor(private readonly deps: LoadWeeklyLetterDeps) {}

	async execute(): Promise<WeeklyLetter | null> {
		try {
			return await this.deps.letters.newest();
		} catch {
			return null;
		}
	}
}
