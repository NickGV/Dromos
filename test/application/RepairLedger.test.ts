import { describe, expect, it } from 'vitest';
import { RepairLedger } from '../../src/application/RepairLedger';
import { row } from '../domain/ledger/ledgerFixtures';
import { InMemoryLedgerRepository } from '../fakes/InMemoryLedgerRepository';

const A = '3f2a1c8e-0000-4000-8000-00000000000a';
const NOTE = 'Dromos/Ledger/2026-12.md';
const covered = { path: NOTE, line: 12, text: `| 2026-12-099 | ${A} | Rutina | daily | reposo | 5 | complete | 1 |` };
const stranger = { path: NOTE, line: 13, text: '| 2026-12-09 | nope | typed by hand | todo |  | ten | complete | 1 |' };

// perf-improvements S1: "Repair the ledger": plan first, remove only on confirm, never a readable row.
describe('RepairLedger', () => {
	it('plans the covered line and the one it keeps, and writes nothing', async () => {
		const ledger = new InMemoryLedgerRepository([row({ habiticaId: A, date: '2026-12-09', kind: 'daily', skill: 'reposo', xp: 5 })], [covered, stranger]);

		const plan = await new RepairLedger({ ledger }).plan();

		expect(plan.removable).toEqual([covered]);
		expect(plan.kept).toEqual([stranger]);
		expect(ledger.removed).toEqual([]);
	});

	it('removes exactly the planned lines on apply, and answers how many went', async () => {
		const ledger = new InMemoryLedgerRepository([row({ habiticaId: A, date: '2026-12-09', kind: 'daily', skill: 'reposo', xp: 5 })], [covered, stranger]);
		const repair = new RepairLedger({ ledger });

		const removed = await repair.apply(await repair.plan());

		expect(removed).toBe(1);
		expect(ledger.removed).toEqual([[covered]]);
		expect((await ledger.readAll()).unreadable).toEqual([stranger]);
		expect((await ledger.readAll()).rows).toHaveLength(1);
	});

	it('has nothing to remove when no line is covered, and apply then writes nothing', async () => {
		const ledger = new InMemoryLedgerRepository([], [stranger]);
		const repair = new RepairLedger({ ledger });

		expect(await repair.apply(await repair.plan())).toBe(0);
		expect(ledger.removed).toEqual([]);
	});

	it('lets a failed read of the ledger reject, so nothing is removed on a guess', async () => {
		const ledger = new InMemoryLedgerRepository();
		ledger.failReadWith = new Error('unreadable');

		await expect(new RepairLedger({ ledger }).plan()).rejects.toThrow('unreadable');
	});
});
