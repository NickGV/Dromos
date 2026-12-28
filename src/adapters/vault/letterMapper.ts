import { addDays, isCalendarDate, type WeeklyLetter } from '../../domain';
import { prefersNamedAfter, type AppNote } from './appNoteMapper';
import { asRecord } from './frontmatterFields';

/** The note type Esdras writes for the letter of a week (Dromos ADR-024). */
export const LETTER_TYPE = 'dromos-letter';

/** The frontmatter block that opens a note, its closing line included. */
const FRONTMATTER = /^---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/;
/** A letter is about seven days, Sunday to Saturday. */
const LAST_DAY = 6;

/**
 * The letter of the newest week among `notes`, all of them letters, without its text (weekly-letter
 * S6). One without a valid `start` names no week and is skipped; one without a valid `end` ends six
 * days later. A copy counts once: the note named exactly `<start>.md` first.
 */
export function newestLetter(notes: readonly AppNote[]): Omit<WeeklyLetter, 'body'> | null {
	let newest: Omit<WeeklyLetter, 'body'> | null = null;
	for (const { path, frontmatter } of notes) {
		const { start, end } = asRecord(frontmatter);
		if (!isCalendarDate(start)) continue;
		if (newest !== null && (start < newest.start || (start === newest.start && !prefersNamedAfter(path, newest.path, start)))) continue;
		newest = { path, start, end: isCalendarDate(end) && end >= start ? end : addDays(start, LAST_DAY) };
	}
	return newest;
}

/** The text of a note without its frontmatter nor the blank lines around it. */
export function noteBody(content: string): string {
	return content.replace(FRONTMATTER, '').trim();
}
