import type { App } from 'obsidian';
import type { LedgerRow, PurseEntry } from '../../domain';
import type { GameCopy } from '../../ports';
import { ledgerNoteName, newServerLedgerNote, parseLedgerNoteName, rowsByMonth, SERVER_LEDGER, withMissingRows } from './ledgerNote';
import { newPurseNote, withMissingEntries } from './purseNote';

/**
 * The copy of the game in `Dromos/Ledger/YYYY-MM.server.md` and `Dromos/Purse.md` (H3 S14). A note is written only when
 * it lacks something, and in one step (`vault.process`), so what somebody wrote in it meanwhile is not lost.
 */
export class VaultGameCopy implements GameCopy {
	constructor(
		private readonly app: Pick<App, 'vault'>,
		/** The vault path of `Dromos/Ledger`, normalized; read each time so an edited setting applies at once. */
		private readonly ledgerFolder: () => string,
		/** The vault path of `Dromos/Purse.md`, normalized. */
		private readonly pursePath: () => string,
		/** Local date as `YYYY-MM-DD`, for the `created` field of a new note. */
		private readonly today: () => string,
	) {}

	firstLedgerMonth(): string | null {
		const folder = this.ledgerFolder();
		const months = this.app.vault.getMarkdownFiles().flatMap((file) => {
			const name = file.parent?.path === folder ? parseLedgerNoteName(file.name) : null;
			return name === null || name.device === SERVER_LEDGER ? [] : [name.month];
		});
		return months.sort()[0] ?? null;
	}

	async addRows(rows: readonly LedgerRow[]): Promise<void> {
		for (const [month, monthRows] of rowsByMonth(rows)) {
			const path = `${this.ledgerFolder()}/${ledgerNoteName(month, SERVER_LEDGER)}`;
			await this.complete(path, () => newServerLedgerNote(month, this.today()), (text) => withMissingRows(text, monthRows));
		}
	}

	async addEntries(entries: readonly PurseEntry[]): Promise<void> {
		if (entries.length === 0) return;
		await this.complete(this.pursePath(), () => newPurseNote(this.today()), (text) => withMissingEntries(text, entries));
	}

	private async complete(path: string, blank: () => string, add: (text: string) => string): Promise<void> {
		const { vault } = this.app;
		const file = vault.getFileByPath(path);
		if (file) {
			// From disk, not from the cache: a row that was just written counts.
			const text = await vault.read(file);
			if (add(text) !== text) await vault.process(file, add);
			return;
		}
		const folder = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
		if (folder !== '' && !vault.getFolderByPath(folder)) await vault.createFolder(folder);
		await vault.create(path, add(blank()));
	}
}
