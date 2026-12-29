import type { CharacterProjection } from './Projections';

/**
 * Outcome of reading the character note. `missing` carries the vault path that
 * was expected (for example `Dromos/Character.md`) so the view can name it (D4).
 * A note without a name is `found` with an empty one.
 */
export type CharacterNameResult =
	| { readonly kind: 'found'; readonly name: string }
	| { readonly kind: 'missing'; readonly path: string };

/** Outcome of writing the projection into the character note. */
export type CharacterSaveResult = 'saved' | 'unchanged' | 'missing';

/** The character note: the game reads only the name in it (H3 S6). */
export interface CharacterRepository {
	/** Reads `<vaultFolder>/Character.md`; resolves `missing` instead of throwing when the note is absent. */
	loadName(): Promise<CharacterNameResult>;

	/**
	 * Writes the derived fields (level, XP, stats) into `Character.md`. It never creates the
	 * note and never touches `name`, `title` or anything the user wrote.
	 */
	saveCharacter(projection: CharacterProjection): Promise<CharacterSaveResult>;
}
