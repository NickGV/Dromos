import type { CharacterNameResult, CharacterProjection, CharacterRepository, CharacterSaveResult } from '../../src/ports';

/** The character note held in memory. `loads` counts reads. */
export class InMemoryCharacterRepository implements CharacterRepository {
	loads = 0;
	/** Every projection saved, in order. */
	readonly saved: CharacterProjection[] = [];
	/** Rejects the reads while it is set. */
	failure: Error | null = null;

	/** What the next read returns; replacing it is like editing `Character.md` by hand. */
	constructor(public result: CharacterNameResult = { kind: 'found', name: 'Nico' }) {}

	loadName(): Promise<CharacterNameResult> {
		this.loads += 1;
		return this.failure ? Promise.reject(this.failure) : Promise.resolve(this.result);
	}

	saveCharacter(projection: CharacterProjection): Promise<CharacterSaveResult> {
		if (this.result.kind === 'missing') return Promise.resolve('missing');
		this.saved.push(projection);
		return Promise.resolve('saved');
	}
}
