import { describe, expect, it } from 'vitest';
import { planLedgerRepair } from '../../../src/domain/ledger/repairPlan';
import { row } from './ledgerFixtures';

const A = '3f2a1c8e-0000-4000-8000-00000000000a';
const B = '9c1b77d2-0000-4000-8000-00000000000b';
const NOTE = 'Dromos/Ledger/2026-12.md';
const OTHER = 'Dromos/Ledger/2026-12.phone-ab12.md';

const line = (path: string, number: number, text: string) => ({ path, line: number, text });

/** The readable row `BAD_DATE` copies: a daily completed on 2026-12-09. */
const twinA = row({ habiticaId: A, date: '2026-12-09', kind: 'daily', skill: 'reposo', xp: 5, source: 'complete', n: 1 });
const twinB = row({ habiticaId: B, date: '2026-12-09', kind: 'todo', skill: 'centinela', xp: 10, source: 'complete', n: 1 });

// The real corruption: Sync merged two devices' appends of the same row as text.
const BAD_DATE = `| 2026-12-099 | ${A} | Rutina | daily | reposo | 5 | complete | 1 |`;
const FUSED_COMPLETES = `| 2026-12-09 | ${B} | Leer | todo | centinela | 10 | complete | 1 | ${A} | Rutina | daily | reposo | 5 | complete | 1 |`;
// The real shape: a todo's complete fragment without its source, fused with a daily's streak.
const FUSED_STREAK = `| 2026-12-09 | ${B} | Leer | todo | centinela | ${A} | Rutina | daily | reposo | 10 | streak | 1 |`;

const removable = (rows: Parameters<typeof planLedgerRepair>[0], text: string) => planLedgerRepair(rows, [line(NOTE, 12, text)]).removable.length === 1;

// perf-improvements S1, L10: a line goes only when every fragment has a readable twin.
describe('planLedgerRepair (perf-improvements S1)', () => {
	it('removes a bad-date line whose full twin is readable: same id, date, kind, skill, xp and source', () => {
		const plan = planLedgerRepair([twinA], [line(NOTE, 12, BAD_DATE)]);

		expect(plan.removable).toEqual([line(NOTE, 12, BAD_DATE)]);
		expect(plan.kept).toEqual([]);
	});

	it('removes a fused line when each of its fragments has a twin', () => {
		expect(removable([twinA, twinB], FUSED_COMPLETES)).toBe(true);
	});

	it('keeps a fragment that is a streak row when only a complete row is readable', () => {
		const streakLine = `| 2026-12-099 | ${A} | Rutina | daily | reposo | 10 | streak | 1 |`;

		expect(removable([twinA, { ...twinA, xp: 10 }], streakLine)).toBe(false);
		expect(removable([twinA, { ...twinA, xp: 10, source: 'streak' }], streakLine)).toBe(true);
	});

	it('keeps a second complete of the same day (n 2) when only the first (n 1) is readable', () => {
		const second = `| 2026-12-099 | ${A} | Rutina | daily | reposo | 5 | complete | 2 |`;

		expect(removable([twinA], second)).toBe(false);
		expect(removable([twinA, { ...twinA, n: 2 }], second)).toBe(true);
	});

	it('keeps a revert when only its complete is readable', () => {
		const revert = `| 2026-12-099 | ${A} | Rutina | daily | reposo | -5 | revert | 1 |`;

		expect(removable([twinA], revert)).toBe(false);
	});

	it('keeps a row of skill y when only the twin with skill x is readable', () => {
		const skillY = `| 2026-12-099 | ${A} | Rutina | daily | y | 5 | complete | 1 |`;

		expect(removable([{ ...twinA, skill: 'x' }], skillY)).toBe(false);
	});

	it('matches an empty skill with an empty cell, and a skill with none', () => {
		const noSkill = `| 2026-12-099 | ${A} | Rutina | daily |  | 5 | complete | 1 |`;

		expect(removable([{ ...twinA, skill: null }], noSkill)).toBe(true);
		expect(removable([twinA], noSkill)).toBe(false);
		expect(removable([{ ...twinA, skill: null }], BAD_DATE)).toBe(false);
	});

	it('keeps the real fused shape, whose streak fragment has no readable streak row, and whose first fragment has no source', () => {
		const plan = planLedgerRepair([twinA, twinB], [line(NOTE, 5, FUSED_STREAK)]);

		expect(plan.removable).toEqual([]);
		expect(plan.kept).toEqual([line(NOTE, 5, FUSED_STREAK)]);
	});

	it('keeps a fused line when one fragment lacks its twin, and when the first fragment has no source cell', () => {
		expect(removable([twinA], FUSED_COMPLETES)).toBe(false);
		expect(removable([twinB], FUSED_COMPLETES)).toBe(false);
	});

	it('keeps a line when the twin is dated on another day than the first date the line holds', () => {
		expect(removable([{ ...twinA, date: '2026-12-10' }], BAD_DATE)).toBe(false);
	});

	it('keeps a line with no Habitica id, or no date', () => {
		const noId = '| 2026-12-09 | not-an-id | typed by hand | todo |  | 10 | complete | 1 |';
		const noDate = `| soon | ${A} | Rutina | daily | reposo | 5 | complete | 1 |`;

		expect(removable([row({ habiticaId: 'not-an-id', date: '2026-12-09' })], noId)).toBe(false);
		expect(removable([twinA], noDate)).toBe(false);
	});

	it('looks for the twin in the whole ledger, whichever note holds it, and compares ids without case', () => {
		const plan = planLedgerRepair([{ ...twinA, habiticaId: A.toUpperCase() }], [line(OTHER, 3, BAD_DATE)]);

		expect(plan.removable).toHaveLength(1);
	});

	it('counts the removable lines per note, in the order the notes first appear, and the lines it keeps', () => {
		const keep = line(NOTE, 10, FUSED_STREAK);

		const plan = planLedgerRepair([twinA], [line(NOTE, 6, BAD_DATE), line(OTHER, 9, BAD_DATE), line(NOTE, 8, BAD_DATE), keep]);

		expect(plan.perNote).toEqual([
			{ path: NOTE, count: 2 },
			{ path: OTHER, count: 1 },
		]);
		expect(plan.kept).toEqual([keep]);
	});

	it('plans nothing when there is no unreadable line', () => {
		expect(planLedgerRepair([row()], [])).toEqual({ removable: [], kept: [], perNote: [] });
	});
});
