import type { App, TFile } from 'obsidian';
import { planLedgerRepair, type LedgerRow } from '../../domain';
import type { LedgerLoadResult, LedgerRepository, UnreadableLedgerEvent } from '../../ports';
import { appendLedgerRows, compareLedgerNotes, ledgerNoteName, newLedgerNote, parseLedgerNote, parseLedgerNoteName, rowsByMonth, withoutUnreadableLines } from './ledgerNote';

/**
 * The ledger notes of `Dromos/Ledger/`: one per month and device, `YYYY-MM.<device>.md`. Several
 * devices appending to one note had Obsidian Sync merge their edits as text, so each device writes
 * only its own notes and the ledger reads all of them as one table. The old shared `YYYY-MM.md` is
 * read and never written again. Each write drops the exact repeats of its note (`appendLedgerRows`).
 * `vault.process` reads and writes a note in one step, so rows already there are never lost, and
 * writes run one after another so two syncs cannot create the same note twice.
 */
export class VaultLedgerRepository implements LedgerRepository {
	private queue: Promise<void> = Promise.resolve();

	constructor(
		private readonly app: Pick<App, 'vault'>,
		/** The vault path of `Dromos/Ledger`, normalized; read each time so an edited setting applies at once. */
		private readonly ledgerFolder: () => string,
		/** This device's name for its notes; asked only when a row is written. */
		private readonly device: () => string,
		/** Local date as `YYYY-MM-DD`, for the `created` field of a new note. */
		private readonly today: () => string,
	) {}

	async readAll(): Promise<LedgerLoadResult> {
		const rows: LedgerRow[] = [];
		const unreadable: UnreadableLedgerEvent[] = [];
		for (const file of this.notes()) {
			const parsed = parseLedgerNote(await this.app.vault.cachedRead(file));
			rows.push(...parsed.rows);
			unreadable.push(...parsed.unreadable.map((line) => ({ path: file.path, ...line })));
		}
		return { rows, unreadable };
	}

	append(rows: readonly LedgerRow[]): Promise<void> {
		return this.enqueue(() => this.appendNow(rows));
	}

	removeUnreadable(lines: readonly UnreadableLedgerEvent[]): Promise<number> {
		return this.enqueue(() => this.removeNow(lines));
	}

	private enqueue<T>(work: () => Promise<T>): Promise<T> {
		const run = this.queue.then(work);
		this.queue = run.then(
			() => undefined,
			() => undefined,
		);
		return run;
	}

	/** The ledger notes of the folder in reading order, whatever order Obsidian lists the files in. */
	private notes(): TFile[] {
		const folder = this.ledgerFolder();
		return this.app.vault
			.getMarkdownFiles()
			.flatMap((file) => {
				const name = file.parent?.path === folder ? parseLedgerNoteName(file.name) : null;
				return name === null ? [] : [{ file, name }];
			})
			.sort((left, right) => compareLedgerNotes(left.name, right.name))
			.map(({ file }) => file);
	}

	private async appendNow(rows: readonly LedgerRow[]): Promise<void> {
		for (const [month, monthRows] of rowsByMonth(rows)) {
			const folder = this.ledgerFolder();
			const path = `${folder}/${ledgerNoteName(month, this.device())}`;
			const file = this.app.vault.getFileByPath(path);
			if (file) {
				await this.app.vault.process(file, (text) => appendLedgerRows(text, monthRows));
				continue;
			}
			if (!this.app.vault.getFolderByPath(folder)) await this.app.vault.createFolder(folder);
			await this.app.vault.create(path, appendLedgerRows(newLedgerNote(month, this.today()), monthRows));
		}
	}

	/**
	 * Removes the confirmed lines that the ledger, as it is now, still lets go. The rows of the other notes are
	 * read just before; those of the note being written are read inside `vault.process`, from the text it
	 * writes, so what is checked is what is replaced. A line whose twin disappeared since the plan stays.
	 */
	private async removeNow(lines: readonly UnreadableLedgerEvent[]): Promise<number> {
		const ledgerNotes = new Map(this.notes().map((file) => [file.path, file]));
		const byPath = new Map<string, Set<string>>();
		for (const line of lines) {
			if (ledgerNotes.has(line.path)) byPath.set(line.path, (byPath.get(line.path) ?? new Set()).add(line.text));
		}
		if (byPath.size === 0) return 0;

		const rowsOfOthers = new Map<string, readonly LedgerRow[]>();
		for (const [path, file] of ledgerNotes) rowsOfOthers.set(path, parseLedgerNote(await this.app.vault.read(file)).rows);

		let removed = 0;
		for (const [path, confirmed] of byPath) {
			const file = ledgerNotes.get(path);
			if (file === undefined) continue;
			const others = [...rowsOfOthers].filter(([other]) => other !== path).flatMap(([, rows]) => rows);
			await this.app.vault.process(file, (text) => {
				const result = withoutUnreadableLines(text, confirmed, (unreadable, rows) => {
					const fresh = planLedgerRepair([...others, ...rows], unreadable.map((line) => ({ path, ...line })));
					return new Set(fresh.removable.map((line) => line.text));
				});
				removed += result.removed;
				return result.text;
			});
		}
		return removed;
	}
}
