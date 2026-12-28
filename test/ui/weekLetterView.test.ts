import { describe, expect, it } from 'vitest';
import type { WeeklyLetter } from '../../src/domain';
import { createTranslator } from '../../src/i18n';
import { markWeekLetterRead, storedWeekLetterMark, WEEK_LETTER_READ_KEY } from '../../src/ui/containers/weekLetter';
import { openLetterView, sealedLetterView } from '../../src/ui/presenters/weekLetterView';
import { InMemoryDeviceStore } from '../fakes/InMemoryDeviceStore';

const es = createTranslator('es');
const en = createTranslator('en');

function letter(start = '2026-12-20', end = '2026-12-26', body = 'Querido Nick:'): WeeklyLetter {
	return { path: `Dromos/Letters/${start}.md`, start, end, body };
}

// weekly-letter S8: the letter is named by its dates, never by a week number.
describe('sealedLetterView: the letter at the foot of "Your week"', () => {
	it('names the letter and its days', () => {
		expect(sealedLetterView(letter(), null, es)).toEqual({ title: 'Carta de la semana', dates: '20–26 dic', from: 'De Esdras', isNew: true, state: 'Carta nueva' });
		expect(sealedLetterView(letter(), null, en)).toEqual({ title: 'Letter of the week', dates: '20–26 Dec', from: 'From Esdras', isNew: true, state: 'New letter' });
	});

	it('names both months when the week crosses one', () => {
		expect(sealedLetterView(letter('2026-12-27', '2027-01-02'), null, es).dates).toBe('27 dic – 2 ene');
	});
});

describe('openLetterView: the letter in its modal', () => {
	it('gives the title, the days on their own line, and the text to render from its note', () => {
		expect(openLetterView(letter(), es)).toEqual({
			ariaLabel: 'Carta de Esdras. Del 20 al 26 de diciembre de 2026',
			title: 'Carta de Esdras',
			dates: 'Del 20 al 26 de diciembre de 2026',
			body: 'Querido Nick:',
			sourcePath: 'Dromos/Letters/2026-12-20.md',
			foldLabel: 'Doblar la carta',
		});
	});

	it('writes the days across two months, and both years only when they differ', () => {
		expect(openLetterView(letter('2026-11-29', '2026-12-05'), es).dates).toBe('Del 29 de noviembre al 5 de diciembre de 2026');
		expect(openLetterView(letter('2026-12-27', '2027-01-02'), es).dates).toBe('Del 27 de diciembre de 2026 al 2 de enero de 2027');
	});

	it('writes them in English', () => {
		expect(openLetterView(letter(), en)).toMatchObject({ title: 'Letter from Esdras', dates: 'December 20 to 26, 2026', foldLabel: 'Fold the letter' });
		expect(openLetterView(letter('2026-11-29', '2026-12-05'), en).dates).toBe('November 29 to December 5, 2026');
		expect(openLetterView(letter('2026-12-27', '2027-01-02'), en).dates).toBe('December 27, 2026 to January 2, 2027');
	});
});

// S7: read is a mark of this device, never of the note.
describe('the read mark of the weekly letter', () => {
	const stateOn = (store: InMemoryDeviceStore, shown: WeeklyLetter): string => sealedLetterView(shown, storedWeekLetterMark(store), es).state;

	it('says "Leída" once this device opened it, and stays new on another device', () => {
		const store = new InMemoryDeviceStore();

		expect(stateOn(store, letter())).toBe('Carta nueva');
		const mark = markWeekLetterRead(letter(), store);

		expect(store.read(WEEK_LETTER_READ_KEY)).toEqual(mark);
		expect(stateOn(store, letter())).toBe('Leída');
		expect(stateOn(new InMemoryDeviceStore(), letter())).toBe('Carta nueva');
		expect(sealedLetterView(letter(), mark, en)).toMatchObject({ isNew: false, state: 'Read' });
	});

	it('is new again when Esdras writes the next week, or rewrites this one', () => {
		const store = new InMemoryDeviceStore();
		markWeekLetterRead(letter(), store);

		expect(stateOn(store, letter('2026-12-27', '2027-01-02'))).toBe('Carta nueva');
		expect(stateOn(store, letter('2026-12-20', '2026-12-26', 'Querido Nick: otra vez'))).toBe('Carta nueva');
	});

	it('does not share its key with the mark of the daily letter, and takes an odd stored value as unread', () => {
		expect(WEEK_LETTER_READ_KEY).not.toBe('briefing-read');
		for (const odd of ['2026-12-20', 7, {}, { start: '2026-12-20' }, []]) expect(sealedLetterView(letter(), odd, es).isNew, JSON.stringify(odd)).toBe(true);
	});
});
