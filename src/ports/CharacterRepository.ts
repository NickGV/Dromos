import type { CharacterProjection, ProjectionSaveResult } from './Projections';

/**
 * Outcome of reading the character note. `missing` carries the vault path that
 * was expected (for example `Dromos/Character.md`) so the view can name it (D4).
 * A note without a name is `found` with an empty one.
 */
export type CharacterNameResult =
	| { readonly kind: 'found'; readonly name: string }
	| { readonly kind: 'missing'; readonly path: string };

/** The character note: the game reads only the name in it (H3 S6). */
export interface CharacterRepository {
	/** Reads `<vaultFolder>/Character.md`; resolves `missing` instead of throwing when the note is absent. */
	loadName(): Promise<CharacterNameResult>;

	/**
	 * Writes the derived fields (level, XP, stats) into `Character.md`. It never creates the
	 * note and never touches `name`, `title` or anything the user wrote. It never takes the XP down,
	 * unless what the note holds is `written`, the XP the last copy left there.
	 */
	saveCharacter(projection: CharacterProjection, written: number | null): Promise<ProjectionSaveResult>;
}
