import { describe, expect, it } from 'vitest';
import { planLedgerRepair } from '../../../src/domain/ledger/repairPlan';
import { row } from './ledgerFixtures';

const A = '3f2a1c8e-0000-4000-8000-00000000000a';
const B = '9c1b77d2-0000-4000-8000-00000000000b';
const NOTE = 'Dromos/Ledger/2026-12.md';
const OTHER = 'Dromos/Ledger/2026-12.phone-ab12.md';

const line = (path: string, number: number, text: string) => ({ path, line: number, text });

// The real corruption: Sync merged two devices' appends of the same row as text.
const FUSED_DATE = `| 2026-12-099 | ${A} | Rutina | daily | reposo | 5 | complete | 1 |`;
const FUSED_ROWS = `| 2026-12-09 | ${B} | Leer | todo | centinela | ${A} | Rutina | daily | reposo | 10 | streak | 1 |`;

describe('planLedgerRepair (perf-improvements S1)', () => {
	it('removes a line with a corrupted date when its id has a readable row on the first date it contains', () => {
		const rows = [row({ habiticaId: A, date: '2026-12-09', kind: 'daily', source: 'complete' })];

		const plan = planLedgerRepair(rows, [line(NOTE, 12, FUSED_DATE)]);

		expect(plan.removable).toEqual([line(NOTE, 12, FUSED_DATE)]);
		expect(plan.kept).toEqual([]);
	});

	it('keeps it when the id has a row on another day only', () => {
		const rows = [row({ habiticaId: A, date: '2026-12-10' })];

		const plan = planLedgerRepair(rows, [line(NOTE, 12, FUSED_DATE)]);

		expect(plan.removable).toEqual([]);
		expect(plan.kept).toEqual([line(NOTE, 12, FUSED_DATE)]);
	});

	it('removes a fused line only when every id it holds has a readable row on that date', () => {
		const both = [row({ habiticaId: A, date: '2026-12-09' }), row({ habiticaId: B, date: '2026-12-09' })];
		const onlyA = [row({ habiticaId: A, date: '2026-12-09' })];

		expect(planLedgerRepair(both, [line(NOTE, 5, FUSED_ROWS)]).removable).toHaveLength(1);
		const partial = planLedgerRepair(onlyA, [line(NOTE, 5, FUSED_ROWS)]);
		expect(partial.removable).toEqual([]);
		expect(partial.kept).toHaveLength(1);
	});

	it('keeps a line with no Habitica id', () => {
		const text = '| 2026-12-09 | not-an-id | typed by hand | todo |  | ten | complete | 1 |';

		const plan = planLedgerRepair([row({ habiticaId: 'not-an-id', date: '2026-12-09' })], [line(NOTE, 4, text)]);

		expect(plan.removable).toEqual([]);
		expect(plan.kept).toEqual([line(NOTE, 4, text)]);
	});

	it('keeps a line with an id and no date', () => {
		const text = `| soon | ${A} | Rutina | daily | reposo | 5 | complete | 1 |`;

		expect(planLedgerRepair([row({ habiticaId: A })], [line(NOTE, 4, text)]).kept).toHaveLength(1);
	});

	it('looks for the row in the whole ledger, whichever note holds it, and compares ids without case', () => {
		const rows = [row({ habiticaId: A.toUpperCase(), date: '2026-12-09' })];

		const plan = planLedgerRepair(rows, [line(OTHER, 3, FUSED_DATE)]);

		expect(plan.removable).toHaveLength(1);
	});

	it('counts the removable lines per note, in the order of the notes, and the lines it keeps', () => {
		const rows = [row({ habiticaId: A, date: '2026-12-09' })];
		const keep = `| 2026-12-09 | ${B} | Leer | todo | centinela | 10 | complete | 1 |x`;

		const plan = planLedgerRepair(rows, [line(NOTE, 6, FUSED_DATE), line(OTHER, 9, FUSED_DATE), line(NOTE, 8, FUSED_DATE), line(NOTE, 10, keep)]);

		expect(plan.perNote).toEqual([
			{ path: NOTE, count: 2 },
			{ path: OTHER, count: 1 },
		]);
		expect(plan.kept).toEqual([line(NOTE, 10, keep)]);
	});

	it('plans nothing when there is no unreadable line', () => {
		expect(planLedgerRepair([row()], [])).toEqual({ removable: [], kept: [], perNote: [] });
	});
});
