import type { WeeklyLetter } from '../../domain';
import type { Translator } from '../../i18n';
import { shortHash } from './briefingText';
import { dayMonth, longDate, monthLong } from './dates';

/**
 * What tells this device that it opened a weekly letter (weekly-letter S7): the week it is about and a
 * hash of its text, so a letter Esdras rewrites is new again. Kept through the device store, never in the vault.
 */
export interface WeekLetterMark {
	readonly start: string;
	readonly hash: string;
}

/** The sealed letter at the foot of "Tu semana". */
export interface SealedLetterView {
	/** "Carta de la semana". */
	readonly title: string;
	/** "20–26 dic", or "27 dic – 2 ene" across two months. */
	readonly dates: string;
	/** "De Esdras". */
	readonly from: string;
	readonly isNew: boolean;
	/** "Carta nueva" while this device has not opened it, "Leída" once it has. */
	readonly state: string;
}

/** The letter unfolded in its modal. */
export interface OpenLetterView {
	/** The modal's name: the title and the days. */
	readonly ariaLabel: string;
	/** "Carta de Esdras". */
	readonly title: string;
	/** "Del 20 al 26 de diciembre de 2026": the days and the year, never a week number (S8). */
	readonly dates: string;
	/** Markdown, as Esdras wrote it. */
	readonly body: string;
	readonly sourcePath: string;
	/** "Doblar la carta". */
	readonly foldLabel: string;
}

/** The letter folded; `readMark` is what this device kept of the last one it opened, and anything but this letter's mark leaves it new. */
export function sealedLetterView(letter: WeeklyLetter, readMark: unknown, t: Translator): SealedLetterView {
	const isNew = !sameMark(readMark, weekLetterMark(letter));
	return { title: t('weekLetter.title'), dates: shortDays(letter, t), from: t('weekLetter.from'), isNew, state: t(isNew ? 'weekLetter.new' : 'weekLetter.read') };
}

export function openLetterView(letter: WeeklyLetter, t: Translator): OpenLetterView {
	const title = t('weekLetter.open.title');
	const dates = longDays(letter, t);
	return { ariaLabel: `${title}. ${dates}`, title, dates, body: letter.body, sourcePath: letter.path, foldLabel: t('weekLetter.fold') };
}

export function weekLetterMark(letter: WeeklyLetter): WeekLetterMark {
	return { start: letter.start, hash: shortHash(letter.body) };
}

// The stored value comes from the device: anything but the mark of this very letter counts as unread.
function sameMark(stored: unknown, mark: WeekLetterMark): boolean {
	if (typeof stored !== 'object' || stored === null) return false;
	const candidate = stored as Partial<Record<keyof WeekLetterMark, unknown>>;
	return candidate.start === mark.start && candidate.hash === mark.hash;
}

function shortDays({ start, end }: WeeklyLetter, t: Translator): string {
	if (start.slice(0, 7) !== end.slice(0, 7)) return t('weekLetter.days.months', { start: dayMonth(start, t), end: dayMonth(end, t) });
	return t('weekLetter.days', { startDay: Number(start.slice(8, 10)), end: dayMonth(end, t) });
}

function longDays({ start, end }: WeeklyLetter, t: Translator): string {
	const year = end.slice(0, 4);
	// `longDate` leaves the year out for a day of the year it is given: each day here is given its own, or none.
	if (start.slice(0, 4) !== year) return t('weekLetter.longDays.years', { start: longDate(start, '', t), end: longDate(end, '', t) });
	if (start.slice(0, 7) !== end.slice(0, 7)) return t('weekLetter.longDays.months', { start: longDate(start, start, t), end: longDate(end, end, t), year });
	return t('weekLetter.longDays', { startDay: Number(start.slice(8, 10)), endDay: Number(end.slice(8, 10)), month: monthLong(end, t), year });
}
