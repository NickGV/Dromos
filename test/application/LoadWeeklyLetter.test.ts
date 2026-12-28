import { describe, expect, it } from 'vitest';
import { LoadWeeklyLetter } from '../../src/application/LoadWeeklyLetter';

const LETTER = { path: 'Dromos/Letters/2026-12-20.md', start: '2026-12-20', end: '2026-12-26', body: 'Querido Nick:' };

describe('LoadWeeklyLetter: the newest letter of the week (weekly-letter S6)', () => {
	it('gives the newest letter', async () => {
		expect(await new LoadWeeklyLetter({ letters: { newest: () => Promise.resolve(LETTER) } }).execute()).toEqual(LETTER);
	});

	it('never rejects: a letter that cannot be read shows as none', async () => {
		expect(await new LoadWeeklyLetter({ letters: { newest: () => Promise.reject(new Error('vault')) } }).execute()).toBeNull();
	});
});
