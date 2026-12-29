import { describe, expect, it } from 'vitest';
import { projectGame, unlockEvidence, type GameNotes } from '../../src/application/gameProjection';
import { campaign } from '../domain/campaign/campaignFixtures';
import { skill } from '../domain/skill/skillFixtures';
import { anUnlockedSkill, aServerCharacter, aServerDaily, aServerRow, aServerSkill, aServerState, aServerTodo, TODAY } from '../fakes/serverGame';

const ranks = [0, 1, 2, 3, 4].map((index) => ({ name: `Rank ${index}`, description: '' }));
const LECTOR = skill({ id: 'lector', name: 'Lector', stat: 'inteligencia', ranks, requirements: [{ kind: 'quests', count: 5 }] });
const ESCRIBA = skill({ id: 'escriba', name: 'Escriba', stat: 'sabiduria', requirements: [] });

const notes = (overrides: Partial<GameNotes> = {}): GameNotes => ({ skills: [LECTOR, ESCRIBA], invalidSkills: [], completedCampaigns: [], invalidRules: null, ...overrides });

describe('projectGame: the progress of the server on the skills of the notes (H3 S6)', () => {
	it('gives the character as the server counts it, with the version it comes from', () => {
		const state = aServerState({ version: 12, character: aServerCharacter({ xp: 135, level: 2, xpIntoLevel: 35, xpToNext: 283, completions: 14 }) });

		expect(projectGame(notes(), state, [], TODAY)).toMatchObject({ version: 12, character: { level: 2, totalXp: 135, xpIntoLevel: 35, xpToNext: 283 }, completedQuests: 14 });
	});

	it('gives each note its progress, whatever the note says, and a skill the server does not know is locked', () => {
		const written = { ...LECTOR, unlocked: false, unlockedOn: null };
		const bragging = { ...ESCRIBA, unlocked: true, unlockedOn: '2026-01-01' };
		const state = aServerState({ skills: [anUnlockedSkill('lector', { unlockedOn: '2026-11-02', xp: 400, level: 5, xpIntoLevel: 10, xpToNext: 900, rankIndex: 1, todosDone: 3 })] });

		const { skills } = projectGame(notes({ skills: [written, bragging] }), state, [], TODAY);

		expect(skills[0]).toMatchObject({
			skill: { id: 'lector', name: 'Lector', unlocked: true, unlockedOn: '2026-11-02' },
			xp: 400,
			standing: { level: 5, xpIntoLevel: 10, xpToNext: 900, rankIndex: 1 },
			rank: { name: 'Rank 1' },
			requirements: [{ done: 3, total: 5, met: false }],
			recent: [],
		});
		expect(skills[1]).toMatchObject({ skill: { id: 'escriba', unlocked: false, unlockedOn: null }, xp: 0, standing: { level: 0, xpToNext: null, rankIndex: null }, rank: null });
	});

	it('prices each task by the rules of the server, naming its skills', () => {
		const tasks = [aServerTodo('a', { difficulty: 'hard', skills: ['lector', 'escriba'] }), aServerTodo('b', { difficulty: 'trivial', skills: ['sin-nota'] }), aServerDaily('d', { difficulty: 'medium' })];
		const { rules } = aServerState();
		const xp = { ...rules.xp, todo: { ...rules.xp.todo, hard: 40, trivial: 1 }, daily: { ...rules.xp.daily, medium: 8 } };

		expect(projectGame(notes(), aServerState({ tasks, rules: { ...rules, xp } }), [], TODAY).questPrices).toEqual(
			new Map([
				['a', { xp: 40, skills: [{ id: 'lector', name: 'Lector' }, { id: 'escriba', name: 'Escriba' }] }],
				['b', { xp: 1, skills: [{ id: 'sin-nota', name: 'sin-nota' }] }],
				['d', { xp: 8, skills: [] }],
			]),
		);
	});

	it('lists the last five rows of each skill, newest first and signed', () => {
		const rows = [
			aServerRow('One', { day: '2026-11-01', skill: 'lector' }),
			aServerRow('Two', { day: '2026-11-02', skill: 'lector' }),
			aServerRow('Three', { day: '2026-11-03', skill: 'lector' }),
			aServerRow('Three', { day: '2026-11-03', skill: 'lector', xp: -10, source: 'revert' }),
			aServerRow('Four', { day: '2026-11-04', skill: 'lector' }),
			aServerRow('Five', { day: '2026-11-05', skill: 'lector', xp: 25 }),
			aServerRow('Plain', { day: '2026-11-06' }),
		];

		const { skills } = projectGame(notes(), aServerState(), rows, TODAY);

		expect(skills[0]?.recent).toEqual([
			{ date: '2026-11-05', task: 'Five', xp: 25, source: 'complete' },
			{ date: '2026-11-04', task: 'Four', xp: 10, source: 'complete' },
			{ date: '2026-11-03', task: 'Three', xp: -10, source: 'revert' },
			{ date: '2026-11-03', task: 'Three', xp: 10, source: 'complete' },
			{ date: '2026-11-02', task: 'Two', xp: 10, source: 'complete' },
		]);
		expect(skills[1]?.recent).toEqual([]);
	});

	it('tells the last five deeds and the weeks, a deed of two skills once, with the names of their skills', () => {
		const rows = [
			aServerRow('Stretch', { day: '2026-11-02', kind: 'daily', xp: 5 }),
			aServerRow('Stretch', { day: '2026-11-02', kind: 'daily', xp: 10, source: 'streak' }),
			aServerRow('Ghost', { day: '2026-11-03', skill: 'gone' }),
			aServerRow('Write', { skill: 'lector', xp: 25 }),
			aServerRow('Write', { skill: 'escriba', xp: 25 }),
		];

		const { deeds, history } = projectGame(notes(), aServerState(), rows, TODAY);

		const write = { date: TODAY, task: 'Write', xp: 25, source: 'complete', skills: [{ id: 'lector', name: 'Lector' }, { id: 'escriba', name: 'Escriba' }] };
		expect(deeds).toEqual([
			write,
			{ date: '2026-11-03', task: 'Ghost', xp: 10, source: 'complete', skills: [{ id: 'gone', name: 'gone' }] },
			{ date: '2026-11-02', task: 'Stretch', xp: 10, source: 'streak', skills: [] },
			{ date: '2026-11-02', task: 'Stretch', xp: 5, source: 'complete', skills: [] },
		]);
		expect(history).toMatchObject([
			{ start: '2026-11-02', xp: 25, days: [15, 10, 0, 0, 0, 0, 0] },
			{ start: '2026-11-09', xp: 25, previousXp: 25, days: [0, 25, 0, 0, 0, 0, 0], statXp: { inteligencia: 25, sabiduria: 25 }, deeds: [write] },
		]);
	});

	it('keeps the notes that could not be read', () => {
		const invalidSkills = [{ path: 'Dromos/Skills/bad.md', reason: 'Unknown stat "x".' }];
		const invalidRules = { path: 'Dromos/Rules.md', fields: ['xp.todo.easy'] };

		expect(projectGame(notes({ invalidSkills, invalidRules }), aServerState(), [], TODAY)).toMatchObject({ invalidSkills, invalidRules });
	});
});

describe('unlockEvidence (H3 S7)', () => {
	it('joins the to-dos and the longest streak the server counts with the campaigns of the notes', () => {
		const state = aServerState({
			skills: [aServerSkill('lector', { todosDone: 4 })],
			tasks: [aServerDaily('d1', { skills: ['lector'], streak: 3 }), aServerDaily('d2', { skills: ['lector'], streak: 9 }), aServerDaily('d3', { streak: 50 }), aServerTodo('t', { skills: ['lector'] })],
		});
		const evidenceOf = unlockEvidence({ completedCampaigns: [campaign({ status: 'completed', skills: ['lector'] })] }, state);

		expect(evidenceOf('lector')).toEqual({ quests: 4, campaigns: 1, habitStreak: 9 });
		expect(evidenceOf('escriba')).toEqual({ quests: 0, campaigns: 0, habitStreak: 0 });
	});
});
