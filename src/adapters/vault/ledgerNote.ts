import type { LedgerRow, LedgerSource, XpKind } from '../../domain';
import { oneOf } from './frontmatterFields';
import { frontmatterEnd, splitCells, tableCell } from './markdownTable';

/** A row of the table that could not be read: shown in the UI as an unreadable event. */
export interface UnreadableLedgerLine {
	/** 1-based line of the note. */
	readonly line: number;
	readonly text: string;
}

export interface ParsedLedger {
	readonly rows: readonly LedgerRow[];
	readonly unreadable: readonly UnreadableLedgerLine[];
}

const COLUMNS = ['date', 'habitica_id', 'task', 'kind', 'skill', 'xp', 'source', 'n'] as const;
const HEADER = `| ${COLUMNS.join(' | ')} |`;
const SEPARATOR = `|${COLUMNS.map(() => '---').join('|')}|`;
const KINDS: readonly XpKind[] = ['todo', 'daily'];
const SOURCES: readonly LedgerSource[] = ['complete', 'revert', 'streak'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const INTEGER = /^-?\d+$/;
const POSITIVE = /^[1-9]\d*$/;

/** Which month and which device a ledger note belongs to; `device` is `null` for the old shared `YYYY-MM.md`. */
export interface LedgerNoteName {
	readonly month: string;
	readonly device: string | null;
}

const NOTE_NAME = /^(\d{4}-\d{2})(?:\.([A-Za-z0-9_-]+))?\.md$/;

/** The file name of a ledger note: `YYYY-MM.<device>.md`, or the old shared `YYYY-MM.md` without a device. */
export function ledgerNoteName(month: string, device: string | null): string {
	return device === null ? `${month}.md` : `${month}.${device}.md`;
}

/** The month and device a file name says, or `null` when it is not a ledger note. */
export function parseLedgerNoteName(fileName: string): LedgerNoteName | null {
	const match = NOTE_NAME.exec(fileName);
	return match ? { month: match[1] as string, device: match[2] ?? null } : null;
}

/**
 * The order the ledger is read in: by month, then the old shared note, then the devices by name, compared by
 * code unit so every device and locale agrees. It depends only on the names, never on who reads or how
 * Obsidian lists the files, so each device merges the same rows in the same order; the first copy of a
 * repeat (`uniqueRows`) is then the same everywhere, and the old shared note, written before the
 * devices had notes of their own, is read before them.
 */
export function compareLedgerNotes(left: LedgerNoteName, right: LedgerNoteName): number {
	return compareText(left.month, right.month) || compareText(left.device ?? '', right.device ?? '');
}

function compareText(left: string, right: string): number {
	return left < right ? -1 : left > right ? 1 : 0;
}

/** `YYYY-MM` of a `YYYY-MM-DD` date: the ledger keeps one note per month. */
export function ledgerMonthOf(date: string): string {
	return date.slice(0, 7);
}

/** Rows grouped by the month of their date, in order of first appearance. */
export function rowsByMonth(rows: readonly LedgerRow[]): Map<string, LedgerRow[]> {
	const groups = new Map<string, LedgerRow[]>();
	for (const row of rows) {
		const month = ledgerMonthOf(row.date);
		groups.set(month, [...(groups.get(month) ?? []), row]);
	}
	return groups;
}

/**
 * Reads the table of a ledger note. Header, separator, frontmatter and prose are
 * skipped; a row that does not parse is reported with its line and the rest keep
 * being read, so one bad line never hides the others.
 */
export function parseLedgerNote(text: string): ParsedLedger {
	const rows: LedgerRow[] = [];
	const unreadable: UnreadableLedgerLine[] = [];
	const lines = text.split('\n');
	let index = frontmatterEnd(lines);
	for (; index < lines.length; index += 1) {
		const line = (lines[index] ?? '').trim();
		if (!line.startsWith('|') || isHeader(line) || isSeparator(line)) continue;
		const row = rowFrom(cells(line));
		if (row === null) unreadable.push({ line: index + 1, text: line });
		else rows.push(row);
	}
	return { rows, unreadable };
}

/**
 * `text` without the table lines that do not parse as a row, whose text is in `confirmed` and that `allowed`
 * still lets go, and how many went. A line is matched by its text, never its number, so a note edited since
 * the lines were listed loses nothing else.
 */
export function withoutUnreadableLines(text: string, confirmed: ReadonlySet<string>, allowed: (unreadable: readonly UnreadableLedgerLine[], rows: readonly LedgerRow[]) => ReadonlySet<string>): { readonly text: string; readonly removed: number } {
	const lines = text.split('\n');
	const parsed = parseLedgerNote(text);
	const allowedTexts = allowed(parsed.unreadable, parsed.rows);
	const drop = new Set(parsed.unreadable.filter((line) => confirmed.has(line.text) && allowedTexts.has(line.text)).map((line) => line.line - 1));
	if (drop.size === 0) return { text, removed: 0 };
	return { text: lines.filter((_, index) => !drop.has(index)).join('\n'), removed: drop.size };
}

/** One table line for a row; a pipe in the title is escaped and a title stays on one line. */
export function formatLedgerRow(row: LedgerRow): string {
	const task = tableCell(row.task);
	return `| ${row.date} | ${tableCell(row.habiticaId)} | ${task} | ${row.kind} | ${tableCell(row.skill ?? '')} | ${row.xp} | ${row.source} | ${row.n} |`;
}

/** The note of one month: frontmatter and an empty table. */
export function newLedgerNote(month: string, created: string): string {
	return `---\ntype: dromos-ledger\ncreated: ${created}\nmonth: ${month}\n---\n\n# Ledger ${month}\n\n${HEADER}\n${SEPARATOR}\n`;
}

/**
 * The note with `rows` added under the last row of its table, and without the rows of that
 * table that repeat an earlier row exactly (ledger-repeats S1): a sync on a stale vault that
 * Obsidian Sync later merged leaves such copies, and each write cleans its month. Everything
 * else is kept as it was. A note that lost its table gets the header again at the end.
 */
export function appendLedgerRows(text: string, rows: readonly LedgerRow[]): string {
	if (rows.length === 0) return text;
	return withoutRepeatedRows(withRowsAdded(text, rows));
}

function withRowsAdded(text: string, rows: readonly LedgerRow[]): string {
	const added = rows.map(formatLedgerRow);
	const lines = text.split('\n');
	const table = ledgerTable(lines, frontmatterEnd(lines));
	if (table === null) return `${text.replace(/\n*$/, '\n')}\n${HEADER}\n${SEPARATOR}\n${added.join('\n')}\n`;
	const before = lines.slice(0, table.end + 1).join('\n');
	const after = lines.slice(table.end + 1).join('\n');
	return `${before}\n${added.join('\n')}\n${after}`;
}

/**
 * `text` without the ledger rows whose eight cells equal those of an earlier row; the first
 * copy keeps its place and its spacing. The kept copy is the one `uniqueRows` reads, so the
 * game reads the same. A line that does not parse as a row always stays: it is the user's to fix.
 */
function withoutRepeatedRows(text: string): string {
	const lines = text.split('\n');
	const table = ledgerTable(lines, frontmatterEnd(lines));
	if (table === null) return text;
	const seen = new Set<string>();
	const kept = lines.filter((line, index) => {
		if (index <= table.header || index > table.end) return true;
		const values = cells(line.trim());
		if (rowFrom(values) === null) return true;
		const key = JSON.stringify(values);
		if (seen.has(key)) return false;
		seen.add(key);
		return true;
	});
	return kept.length === lines.length ? text : kept.join('\n');
}

/**
 * Where the ledger table sits: its header line and its last line, the run of `|` lines that
 * starts at the ledger header. Any other table or pipe line lower in the note is the user's
 * and is not touched. `null` when the note has no ledger header.
 */
function ledgerTable(lines: readonly string[], start: number): { readonly header: number; readonly end: number } | null {
	const header = lines.findIndex((line, index) => index >= start && line.trim().startsWith('|') && isHeader(line.trim()));
	if (header === -1) return null;
	let end = header;
	while (end + 1 < lines.length && (lines[end + 1] ?? '').trim().startsWith('|')) end += 1;
	return { header, end };
}

function cells(line: string): string[] {
	return splitCells(line);
}

function isHeader(line: string): boolean {
	return cells(line)[0]?.toLowerCase() === 'date';
}

function isSeparator(line: string): boolean {
	return cells(line).every((cell) => /^:?-+:?$/.test(cell));
}

function rowFrom(values: readonly string[]): LedgerRow | null {
	if (values.length !== COLUMNS.length) return null;
	const [date, habiticaId, task, kind, skill, xp, source, n] = values as [string, string, string, string, string, string, string, string];
	const parsedKind = oneOf(KINDS, kind);
	const parsedSource = oneOf(SOURCES, source);
	if (!DATE.test(date) || habiticaId === '' || parsedKind === null || parsedSource === null) return null;
	if (!INTEGER.test(xp) || !POSITIVE.test(n)) return null;
	return { date, habiticaId, task, kind: parsedKind, skill: skill === '' ? null : skill, xp: Number(xp), source: parsedSource, n: Number(n) };
}
