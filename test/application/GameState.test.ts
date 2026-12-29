import { describe, expect, it } from 'vitest';
import { GameState, type GameResult } from '../../src/application/GameState';

const NOW = new Date('2026-11-03T15:00:00.000Z');

function result(overrides: Partial<GameResult> = {}): GameResult {
	return {
		version: 4,
		character: { level: 2, totalXp: 120, xpIntoLevel: 20, xpToNext: 141 },
		skills: [],
		invalidSkills: [{ path: 'Dromos/Skills/bad.md', reason: 'Unknown stat "x".' }],
		invalidRules: null,
		questPrices: new Map(),
		completedQuests: 7,
		deeds: [],
		history: [],
		...overrides,
	};
}

describe('GameState', () => {
	it('shows what a sync recorded as before, and keeps its quest prices, its count of completions, its deeds and its weeks through later status changes (game-ui S6, S15, S18, M9 S1)', () => {
		const state = new GameState();
		const questPrices = new Map([['a', { xp: 10, skills: [{ id: 'lector', name: 'Lector' }] }]]);
		const deeds = [{ date: '2026-11-02', task: 'Read 20 pages', xp: 10, source: 'complete' as const, skills: [{ id: 'lector', name: 'Lector' }] }];
		const zero = { fuerza: 0, vitalidad: 0, inteligencia: 0, sabiduria: 0, espiritu: 0, disciplina: 0 };
		const history = [{ start: '2026-11-02', xp: 10, previousXp: null, days: [10, 0, 0, 0, 0, 0, 0], statXp: { ...zero, sabiduria: 10 }, unskilledXp: 0, deeds }];

		state.recordSuccess(result({ questPrices, deeds, history }), NOW);
		state.setStatus({ kind: 'syncing' });
		state.dismissEvents();

		expect(state.snapshot()).toEqual({
			status: { kind: 'syncing' },
			lastSyncedAt: NOW,
			version: 4,
			character: { level: 2, totalXp: 120, xpIntoLevel: 20, xpToNext: 141 },
			skills: [],
			events: [],
			invalidSkills: [{ path: 'Dromos/Skills/bad.md', reason: 'Unknown stat "x".' }],
			invalidRules: null,
			questPrices,
			completedQuests: 7,
			deeds,
			history,
		});
	});

	it('shows the game of an earlier session with its hour, whatever the status says, and keeps the events', () => {
		const state = new GameState();
		state.setStatus({ kind: 'syncing' });
		state.addEvents([{ kind: 'character-level', level: 2 }]);

		state.restore(result(), NOW);

		expect(state.snapshot()).toMatchObject({ status: { kind: 'syncing' }, lastSyncedAt: NOW, version: 4, completedQuests: 7, events: [{ kind: 'character-level', level: 2 }] });
	});

	it('forgets the game shown when there is none to restore: it was of another account', () => {
		const state = new GameState();
		state.recordSuccess(result(), NOW);

		state.restore(null, null);

		expect(state.snapshot()).toEqual({ status: { kind: 'synced' }, lastSyncedAt: null, version: null, character: null, skills: null, events: [], invalidSkills: [], invalidRules: null });
	});

	it('hands each event over once, also after the banner was closed, and shows the ones only told in no banner', () => {
		const state = new GameState();
		state.addEvents([{ kind: 'skill-unlocked', skillId: 'lector', name: 'Lector' }]);
		state.announce([{ kind: 'level-bonus', level: 2, gold: 20 }]);
		expect(state.snapshot().events.map(({ kind }) => kind)).toEqual(['skill-unlocked']);

		state.dismissEvents();

		expect(state.snapshot().events).toEqual([]);
		expect(state.takeAnnouncements().map(({ kind }) => kind)).toEqual(['skill-unlocked', 'level-bonus']);
		expect(state.takeAnnouncements()).toEqual([]);
	});
});
