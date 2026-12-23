/** A markdown file as the ledger repository sees it. */
interface FakeLedgerFile {
	readonly path: string;
	readonly name: string;
	readonly parent: { readonly path: string };
}

/**
 * The slice of Obsidian's vault the ledger repository uses, without importing `obsidian`: notes by
 * path, listed in the order they are given (Obsidian lists them in no promised order), read,
 * processed in one step and created. `calls` records each write in order. Cast `app` to the
 * repository's constructor parameter.
 */
export function fakeLedgerVault(notes: Readonly<Record<string, string>> = {}, folders: readonly string[] = []) {
	const texts = new Map(Object.entries(notes));
	const made = new Set(folders);
	const calls: string[] = [];
	const fileOf = (path: string): FakeLedgerFile => ({ path, name: path.slice(path.lastIndexOf('/') + 1), parent: { path: path.slice(0, path.lastIndexOf('/')) } });
	const files = new Map<string, FakeLedgerFile>([...texts.keys()].map((path) => [path, fileOf(path)]));

	return {
		calls,
		/** The text of a note, or `undefined` when there is none. */
		text: (path: string) => texts.get(path),
		paths: () => [...texts.keys()],
		app: {
			vault: {
				getMarkdownFiles: () => [...files.values()],
				getFileByPath: (path: string) => files.get(path) ?? null,
				getFolderByPath: (path: string) => (made.has(path) ? { path } : null),
				cachedRead: (file: FakeLedgerFile) => Promise.resolve(texts.get(file.path) ?? ''),
				read: (file: FakeLedgerFile) => Promise.resolve(texts.get(file.path) ?? ''),
				process: (file: FakeLedgerFile, change: (text: string) => string) => {
					calls.push(`process ${file.path}`);
					const next = change(texts.get(file.path) ?? '');
					texts.set(file.path, next);
					return Promise.resolve(next);
				},
				create: (path: string, text: string) => {
					calls.push(`create ${path}`);
					texts.set(path, text);
					const file = fileOf(path);
					files.set(path, file);
					return Promise.resolve(file);
				},
				createFolder: (path: string) => {
					calls.push(`createFolder ${path}`);
					made.add(path);
					return Promise.resolve();
				},
			},
		},
	};
}
