import type { App } from 'obsidian';
import type { WeeklyLetter } from '../../domain';
import type { LetterRepository } from '../../ports';
import { asRecord } from './frontmatterFields';
import { LETTER_TYPE, newestLetter, noteBody } from './letterMapper';

/**
 * The weekly letters (Dromos ADR-024), found by `type` alone with `metadataCache`, in any folder
 * (weekly-letter S6). Only the text of the newest one is read, and nothing is ever written: it holds
 * no `fileManager`. A note not cached yet, right after Obsidian starts, is seen by the next read.
 */
export class VaultLetterRepository implements LetterRepository {
	constructor(private readonly app: Pick<App, 'vault' | 'metadataCache'>) {}

	async newest(): Promise<WeeklyLetter | null> {
		const letters = this.app.vault.getMarkdownFiles().flatMap((file) => {
			const frontmatter: unknown = this.app.metadataCache.getFileCache(file)?.frontmatter;
			return asRecord(frontmatter).type === LETTER_TYPE ? [{ path: file.path, frontmatter }] : [];
		});
		const letter = newestLetter(letters);
		const file = letter === null ? null : this.app.vault.getFileByPath(letter.path);
		if (letter === null || file === null) return null;
		const body = noteBody(await this.app.vault.cachedRead(file));
		return body === '' ? null : { ...letter, body };
	}
}
