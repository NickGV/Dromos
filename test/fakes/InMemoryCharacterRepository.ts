import type { CharacterNameResult, CharacterProjection, CharacterRepository, ProjectionSaveResult } from '../../src/ports';

/** The character note held in memory. `loads` counts reads. */
export class InMemoryCharacterRepository implements CharacterRepository {
	loads = 0;
	/** Every projection saved, in order. */
	readonly saved: CharacterProjection[] = [];
	/** The XP the note holds. */
	xp = 0;
	/** Rejects the reads while it is set. */
	failure: Error | null = null;

	/** What the next read returns; replacing it is like editing `Character.md` by hand. */
	constructor(public result: CharacterNameResult = { kind: 'found', name: 'Nico' }) {}

	loadName(): Promise<CharacterNameResult> {
		this.loads += 1;
		return this.failure ? Promise.reject(this.failure) : Promise.resolve(this.result);
	}

	saveCharacter(projection: CharacterProjection, written: number | null): Promise<ProjectionSaveResult> {
		if (this.result.kind === 'missing') return Promise.resolve('missing');
		if (this.xp > projection.totalXp && this.xp !== written) return Promise.resolve('ahead');
		this.xp = projection.totalXp;
		this.saved.push(projection);
		return Promise.resolve('saved');
	}
}
