import { normalizePath, type App } from 'obsidian';
import type { CharacterNameResult, CharacterProjection, CharacterRepository, ProjectionSaveResult } from '../../ports';
import { waitForCache } from './cacheWait';
import { characterNotePath } from './folderPath';
import { asRecord } from './frontmatterFields';
import { applyCharacterProjection, characterProjectionChanged, isCharacterAhead } from './projections';
import { frontmatterOf, onCacheChanged } from './vaultFrontmatter';

/** Longest wait for Obsidian to re-read a note after Dromos saved it. */
const CACHE_WAIT_MS = 3000;

/** `Character.md`: its name is read with `metadataCache`; `saveCharacter` sets the derived fields through `processFrontMatter`. */
export class VaultCharacterRepository implements CharacterRepository {
	/** `vaultFolder` is read on every load, so a settings change applies without rewiring. */
	constructor(
		private readonly app: Pick<App, 'vault' | 'metadataCache' | 'fileManager'>,
		private readonly vaultFolder: () => string,
	) {}

	async loadName(): Promise<CharacterNameResult> {
		const path = normalizePath(characterNotePath(this.vaultFolder()));
		const file = this.app.vault.getFileByPath(path);
		if (!file) return { kind: 'missing', path };
		const { name } = asRecord(await frontmatterOf(this.app, file));
		return { kind: 'found', name: typeof name === 'string' ? name : '' };
	}

	async saveCharacter(projection: CharacterProjection, written: number | null): Promise<ProjectionSaveResult> {
		const file = this.app.vault.getFileByPath(normalizePath(characterNotePath(this.vaultFolder())));
		if (!file) return 'missing';
		const known = await frontmatterOf(this.app, file);
		if (isCharacterAhead(known, projection, written)) return 'ahead';
		if (!characterProjectionChanged(known, projection)) return 'unchanged';

		let ahead = false;
		await this.app.fileManager.processFrontMatter(file, (frontmatter: Record<string, unknown>) => {
			// The cache may be older than the note.
			ahead = isCharacterAhead(frontmatter, projection, written);
			if (!ahead) applyCharacterProjection(frontmatter, projection);
		});
		if (ahead) return 'ahead';
		await waitForCache(
			onCacheChanged(this.app),
			file.path,
			() => !characterProjectionChanged(this.app.metadataCache.getFileCache(file)?.frontmatter, projection),
			CACHE_WAIT_MS,
		);
		return 'saved';
	}
}
