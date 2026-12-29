/**
 * An `obsidian://` link that opens `path` in the vault named `vaultName`. Parentheses are encoded
 * too (`encodeURIComponent` leaves them), so the link can sit inside a Markdown link.
 */
export function obsidianNoteUri(vaultName: string, path: string): string {
	return `obsidian://open?vault=${encodeURIComponent(vaultName)}&file=${encodeURIComponent(path).replace(/\(/g, '%28').replace(/\)/g, '%29')}`;
}

/** The link to a note in the notes of a task: a Markdown link with `text`, which a bare `obsidian://` address is not. */
export function obsidianNoteLink(text: string, vaultName: string, path: string): string {
	return `[${text.replace(/[[\]\\]/g, '\\$&')}](${obsidianNoteUri(vaultName, path)})`;
}
