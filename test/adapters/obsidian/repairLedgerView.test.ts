import { describe, expect, it } from 'vitest';
import { repairDoneMessage, repairLedgerView, repairNothingMessage } from '../../../src/adapters/obsidian/repairLedgerView';
import { createTranslator } from '../../../src/i18n';

const line = (path: string, number: number) => ({ path, line: number, text: `x${number}` });
const plan = {
	removable: [line('Dromos/Ledger/2026-12.md', 1), line('Dromos/Ledger/2026-12.md', 2), line('Dromos/Ledger/2026-12.phone-ab12.md', 3)],
	kept: [line('Dromos/Ledger/2026-12.md', 9)],
	perNote: [
		{ path: 'Dromos/Ledger/2026-12.md', count: 2 },
		{ path: 'Dromos/Ledger/2026-12.phone-ab12.md', count: 1 },
	],
};

describe('repairLedgerView', () => {
	it('says the total, the count per note by its file name, and how many unreadable lines stay', () => {
		expect(repairLedgerView(plan, createTranslator('en'))).toEqual({
			summary: '3 unreadable lines only hold copies of rows the ledger already reads. Removing them changes no level.',
			notes: ['2026-12.md: 2 lines', '2026-12.phone-ab12.md: 1 line'],
			kept: '1 other unreadable line stays. Fix it by hand.',
		});
	});

	it('says nothing about kept lines when none stays, and speaks Spanish', () => {
		const view = repairLedgerView({ ...plan, kept: [] }, createTranslator('es'));

		expect(view.kept).toBeNull();
		expect(view.summary).toBe('3 líneas ilegibles solo contienen copias de filas que el registro ya lee. Quitarlas no cambia ningún nivel.');
	});

	it('answers a toast when nothing can be removed, with the lines that stay', () => {
		const t = createTranslator('en');

		expect(repairNothingMessage({ removable: [], kept: [], perNote: [] }, t)).toBe('No unreadable line to repair.');
		expect(repairNothingMessage({ removable: [], kept: plan.kept, perNote: [] }, t)).toBe('No unreadable line to repair. 1 other unreadable line stays. Fix it by hand.');
	});

	it('answers how many lines it removed', () => {
		expect(repairDoneMessage(1, createTranslator('en'))).toBe('Removed 1 line from the ledger.');
		expect(repairDoneMessage(83, createTranslator('es'))).toBe('Se quitaron 83 líneas del registro.');
	});
});
