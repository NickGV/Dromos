import { describe, expect, it } from 'vitest';
import { recentDeeds } from '../../../src/domain/ledger/recentRows';
import { uniqueRows } from '../../../src/domain/ledger/uniqueRows';
import { row } from './ledgerFixtures';

/** `task-1`: completed, unchecked on 11-05, and unchecked again on 11-08 by a device that missed the first uncheck. */
const staleUncheck = [row({ date: '2026-11-03' }), row({ date: '2026-11-05', xp: -10, source: 'revert' }), row({ date: '2026-11-08', xp: -10, source: 'revert' })];

describe('uniqueRows: a change of a task counts once (ledger-repeats S7)', () => {
	it('keeps the first row of a to-do change, whatever its date', () => {
		expect(uniqueRows(staleUncheck)).toEqual(staleUncheck.slice(0, 2));
		expect(recentDeeds(staleUncheck, 10).map(({ date, source }) => [date, source])).toEqual([
			['2026-11-05', 'revert'],
			['2026-11-03', 'complete'],
		]);
	});

	it('tells apart a daily of two days, whose n restarts every day, and leaves out an exact repeat', () => {
		const daily = (date: string) => row({ habiticaId: 'd', kind: 'daily', xp: 5, date });

		expect(uniqueRows([daily('2026-11-03'), daily('2026-11-04'), daily('2026-11-03')])).toEqual([daily('2026-11-03'), daily('2026-11-04')]);
	});

	it('keeps a row per skill, and each completion of a to-do that was undone', () => {
		const rows = [row({ skill: 'lector' }), row({ skill: 'teologo' }), row({ skill: 'lector', source: 'revert', xp: -10 }), row({ skill: 'lector', n: 2 })];

		expect(uniqueRows(rows)).toEqual(rows);
	});
});
