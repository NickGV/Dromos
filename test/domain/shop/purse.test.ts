import { describe, expect, it } from 'vitest';
import { lastMovements, lastPurchases, type PurseEntry } from '../../../src/domain';

const bonus = (level: number, gold = level * 10): PurseEntry => ({ date: '2026-11-10', kind: 'bonus', what: `Level ${level}`, gold, level, offer: null });
const purchase = (date: string, what: string, gold: number, offer: string | null = null): PurseEntry => ({ date, kind: 'purchase', what, gold, level: null, offer });

describe('lastPurchases (M10 S4)', () => {
	it('lists the purchases only, newest first, at most the number asked', () => {
		const purse = [purchase('2026-11-01', 'Tea', -5), bonus(3), purchase('2026-11-03', 'Coffee', -20), purchase('2026-11-02', 'Film', -15), purchase('2026-11-03', 'Book', -75)];

		expect(lastPurchases(purse, 3).map((entry) => entry.what)).toEqual(['Book', 'Coffee', 'Film']);
	});
});

describe('lastMovements (M14 H3 S18)', () => {
	it('lists the movements of every kind, newest first, at most the number asked', () => {
		const run = { date: '2026-11-03', kind: 'task', what: 'Run', gold: 2, level: null } as const;
		const purse = [purchase('2026-11-01', 'Tea', -5), run, bonus(3), purchase('2026-11-03', 'Book', -75)];

		expect(lastMovements(purse, 3).map((entry) => entry.what)).toEqual(['Level 3', 'Book', 'Run']);
	});
});
