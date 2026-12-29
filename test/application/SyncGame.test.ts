import { describe, expect, it, vi } from 'vitest';
import { GameState } from '../../src/application/GameState';
import { SyncGame } from '../../src/application/SyncGame';
import { ToldLevels } from '../../src/application/ToldLevels';
import { DEFAULT_RULES, type Campaign, type GameRules, type Skill } from '../../src/domain';
import { GameServerError, type RulesLoadResult, type ServerState } from '../../src/ports';
import { campaign } from '../domain/campaign/campaignFixtures';
import { skill } from '../domain/skill/skillFixtures';
import { InMemoryCampaignRepository } from '../fakes/InMemoryCampaignRepository';
import { InMemoryDeviceStore } from '../fakes/InMemoryDeviceStore';
import { InMemoryRulesRepository } from '../fakes/InMemoryRulesRepository';
import { InMemorySkillRepository } from '../fakes/InMemorySkillRepository';
import { anUnlockedSkill, aServedGame, aServerCharacter, aServerDaily, aServerRow, aServerSkill, aServerState, NOW, TODAY } from '../fakes/serverGame';

/** A reading skill that asks for two to-dos. */
const lector = (overrides: Partial<Skill> = {}): Skill => skill({ id: 'lector', name: 'Lector', stat: 'inteligencia', requirements: [{ kind: 'quests', count: 2 }], ...overrides });
/** The same skill as the server knows it. */
const locked = (todosDone = 0) => aServerSkill('lector', { stat: 'inteligencia', todosDone });
const owned = (overrides = {}) => anUnlockedSkill('lector', { stat: 'inteligencia', ...overrides });

interface Options {
	readonly state?: ServerState;
	readonly skills?: Skill[];
	readonly completed?: Campaign[];
	readonly rules?: RulesLoadResult;
}

function setup(options: Options = {}) {
	const served = aServedGame(options.state ?? aServerState({ skills: [locked()] }));
	const store = new InMemoryDeviceStore();
	const skills = new InMemorySkillRepository(options.skills ?? [lector()]);
	const rules = new InMemoryRulesRepository(options.rules);
	const settings = Object.assign(served.settings, { configured: true });
	const copy = { execute: vi.fn(() => Promise.resolve()) };
	/** Obsidian opened again on this device. */
	const reopen = () => {
		const state = new GameState();
		const sync = new SyncGame({
			game: served.reopen().game,
			server: served.server,
			skills,
			campaigns: new InMemoryCampaignRepository([], options.completed ?? []),
			rules,
			told: new ToldLevels(store, () => settings.account),
			clock: served.clock,
			copy,
			state,
			isConfigured: () => settings.configured,
		});
		return { state, sync };
	};
	return { ...served, store, skills, rules, settings, copy, ...reopen(), reopen };
}

/** What the game becomes when somebody plays elsewhere. */
function play(server: { game: ServerState }, change: Partial<ServerState>): void {
	server.game = { ...server.game, ...change, version: server.game.version + 1 };
}

const kinds = (events: readonly { readonly kind: string }[]) => events.map(({ kind }) => kind);

describe('SyncGame: the game of the server (H3 S6)', () => {
	it('starts idle with nothing', () => {
		expect(setup().state.snapshot()).toEqual({ status: { kind: 'idle' }, lastSyncedAt: null, version: null, character: null, skills: null, events: [], invalidSkills: [], invalidRules: null });
	});

	it('starts the copy in the notes once the game is known, without waiting for it, and not when there is no game', async () => {
		const { sync, copy, state, server } = setup();
		const seen: unknown[] = [];
		copy.execute.mockImplementation(() => {
			seen.push(state.snapshot().version);
			return new Promise(() => undefined);
		});

		await sync.execute();
		server.failure = new GameServerError('offline');
		await sync.execute();

		expect(seen).toEqual([1]);
	});

	it('reads the state and the last year of the ledger once, and tells nothing when nothing differs', async () => {
		const { sync, server } = setup({ state: aServerState({ character: aServerCharacter({ xp: 40, xpIntoLevel: 40 }), skills: [owned({ xp: 40, xpIntoLevel: 40 })] }) });
		server.rows = [aServerRow('Read', { skill: 'lector', xp: 40 })];

		const running = sync.execute();
		expect(sync.execute()).toBe(running);
		const snapshot = await running;

		expect(snapshot).toMatchObject({ status: { kind: 'synced' }, lastSyncedAt: NOW, version: 1, character: { level: 1, totalXp: 40 }, deeds: [{ task: 'Read', xp: 40 }] });
		expect(snapshot.skills).toMatchObject([{ skill: { id: 'lector', unlocked: true }, xp: 40, recent: [{ task: 'Read' }] }]);
		expect(server.asked.filter((question) => question !== 'state')).toEqual([`ledger 2025-11-10 ${TODAY}`]);
		expect(server.told).toEqual([]);
	});

	it('reads syncing at once, and shows the last game this device knew before the server answers', async () => {
		const { sync, reopen, server } = setup();
		await sync.execute();
		play(server, { character: aServerCharacter({ xp: 10, xpIntoLevel: 10 }) });
		const { sync: later, state } = reopen();
		const shown: unknown[] = [];

		const running = later.execute(() => shown.push(state.snapshot()));
		expect(state.snapshot().status).toEqual({ kind: 'syncing' });
		await running;

		expect(shown).toMatchObject([{ status: { kind: 'syncing' }, version: 1, lastSyncedAt: NOW, character: { totalXp: 0 } }]);
		expect(state.snapshot()).toMatchObject({ status: { kind: 'synced' }, version: 2, character: { totalXp: 10 } });
	});

	it('asks nothing without a server in the settings, and shows what it knew', async () => {
		const { sync, reopen, settings, server } = setup();
		await sync.execute();
		settings.configured = false;
		const before = server.asked.length;

		const snapshot = await reopen().sync.execute();

		expect(snapshot).toMatchObject({ status: { kind: 'not-configured' }, version: 1, character: { level: 1 } });
		expect(server.asked).toHaveLength(before);
	});

	it('shows nothing of the account that was there before', async () => {
		const { sync, settings, server } = setup();
		await sync.execute();
		settings.account = 'other';
		server.failure = new GameServerError('offline');

		expect(await sync.execute()).toMatchObject({ status: { kind: 'offline' }, lastSyncedAt: null, version: null, character: null, skills: null });
	});

	it.each([
		[new GameServerError('offline'), { kind: 'offline' }],
		[new GameServerError('unauthorized'), { kind: 'unauthorized' }],
		[new GameServerError('rate-limited', { retryAfterSeconds: 12 }), { kind: 'rate-limited', retryAfterSeconds: 12 }],
		[new GameServerError('unavailable'), { kind: 'error' }],
	] as const)('says why the server did not answer (%s) and keeps the last game', async (failure, status) => {
		const { sync, server } = setup();
		const good = await sync.execute();
		server.failure = failure;

		const failed = await sync.execute();

		expect(failed).toEqual({ ...good, status });
	});

	it('shows the game when only the ledger fails, with the rows it knew, and says it', async () => {
		const { sync, server } = setup();
		server.rows = [aServerRow('Read')];
		await sync.execute();
		play(server, { character: aServerCharacter({ xp: 20, xpIntoLevel: 20 }) });
		vi.spyOn(server, 'ledger').mockRejectedValue(new GameServerError('offline'));

		expect(await sync.execute()).toMatchObject({ status: { kind: 'offline' }, version: 2, character: { totalXp: 20 }, deeds: [{ task: 'Read' }] });
	});

	it('says a note failure as an error and tells the server nothing, also when the server failed too', async () => {
		const { sync, skills, server } = setup({ state: aServerState() });
		skills.failWith = new Error('disk');
		expect((await sync.execute()).status).toEqual({ kind: 'error' });

		server.failure = new GameServerError('offline');
		expect((await sync.execute()).status).toEqual({ kind: 'error' });
		expect(server.told).toEqual([]);
	});

	it('asks the server while the notes are still being read (perf S9)', async () => {
		const { sync, skills, server } = setup();
		const list = skills.list.bind(skills);
		let release: () => void = () => undefined;
		vi.spyOn(skills, 'list').mockImplementation(() => new Promise((resolve) => (release = () => resolve(list()))));

		const running = sync.execute();
		expect(server.asked).toEqual(['state']);

		release();
		expect((await running).status).toEqual({ kind: 'synced' });
	});
});

describe('SyncGame: the unlocks it tells the server (H3 S7)', () => {
	const told = async (options: Options) => {
		const { sync, server } = setup(options);
		const snapshot = await sync.execute();
		return { snapshot, told: server.told.filter(({ what }) => what === 'skill').map(({ value }) => value) };
	};

	it('unlocks a skill the day its requirements are met, and shows it unlocked', async () => {
		const { snapshot, told: skills } = await told({ state: aServerState({ skills: [locked(2)] }) });

		expect(skills).toEqual([{ id: 'lector', stat: 'inteligencia', unlockedOn: TODAY }]);
		expect(snapshot).toMatchObject({ version: 2, skills: [{ skill: { unlocked: true, unlockedOn: TODAY }, standing: { level: 1 } }] });
	});

	it('leaves it locked below them', async () => {
		const { snapshot, told: skills } = await told({ state: aServerState({ skills: [locked(1)] }) });

		expect(skills).toEqual([]);
		expect(snapshot.skills).toMatchObject([{ skill: { unlocked: false }, requirements: [{ done: 1, total: 2, met: false }] }]);
	});

	it('never locks again, nor moves the day', async () => {
		expect((await told({ state: aServerState({ skills: [owned({ todosDone: 0 })] }) })).told).toEqual([]);
	});

	it('counts the campaigns, the streaks and the word of the user, and all of them must be met', async () => {
		const state = (streak: number) => aServerState({ skills: [locked()], tasks: [aServerDaily('d', { skills: ['lector'], streak })] });
		const manual = (confirmed: boolean) => ({ kind: 'manual', id: 'x', text: 'Done', confirmed, confirmedOn: null }) as const;
		const asks = (confirmed: boolean) => [lector({ requirements: [{ kind: 'habit', days: 21 }, { kind: 'campaigns', count: 1 }, manual(confirmed)] })];
		const completed = [campaign({ status: 'completed', skills: ['lector'] })];

		expect((await told({ state: state(21), skills: asks(true), completed })).told).toHaveLength(1);
		expect((await told({ state: state(20), skills: asks(true), completed })).told).toEqual([]);
		expect((await told({ state: state(21), skills: asks(true) })).told).toEqual([]);
		expect((await told({ state: state(21), skills: asks(false), completed })).told).toEqual([]);
	});

	it('tells a skill the server does not know, and unlocks it in the same sync when what it counted is enough', async () => {
		const { sync, server } = setup({ state: aServerState() });
		const putSkill = server.putSkill.bind(server);
		vi.spyOn(server, 'putSkill').mockImplementation(async (value) => {
			await putSkill(value);
			// The to-dos with its tag were done before the skill was known.
			play(server, { skills: server.game.skills.map((known) => ({ ...known, todosDone: 2 })) });
		});

		const snapshot = await sync.execute();

		expect(server.told.map(({ value }) => value)).toEqual([
			{ id: 'lector', stat: 'inteligencia', unlockedOn: null },
			{ id: 'lector', stat: 'inteligencia', unlockedOn: TODAY },
		]);
		expect(snapshot.skills).toMatchObject([{ skill: { unlocked: true } }]);
	});

	it('tells the stat of a skill that changed in its note, keeping the unlock', async () => {
		const { told: skills } = await told({ state: aServerState({ skills: [owned()] }), skills: [lector({ stat: 'espiritu' })] });

		expect(skills).toEqual([{ id: 'lector', stat: 'espiritu', unlockedOn: '2026-11-01' }]);
	});

	it('leaves alone a skill of the server without a note', async () => {
		expect((await told({ state: aServerState({ skills: [locked(), aServerSkill('ghost')] }) })).told).toEqual([]);
	});

	it('shows the game when the server does not take it, says why, and tells it again on the next sync', async () => {
		const { sync, server } = setup({ state: aServerState({ skills: [locked(2)] }) });
		const refusing = vi.spyOn(server, 'putSkill').mockRejectedValue(new GameServerError('forbidden'));

		expect(await sync.execute()).toMatchObject({ status: { kind: 'unauthorized' }, version: 1, skills: [{ skill: { unlocked: false } }] });

		refusing.mockRestore();
		expect(await sync.execute()).toMatchObject({ status: { kind: 'synced' }, skills: [{ skill: { unlocked: true } }] });
	});
});

describe('SyncGame: the rules of Rules.md (H3 S7)', () => {
	const RULES: GameRules = { ...DEFAULT_RULES, characterCurve: { base: 10, exponent: 1 }, gold: { ...DEFAULT_RULES.gold, streakBonus: 9 } };
	const { stages: _stages, ...PLAYED } = RULES;

	it('are told when they are not the ones that play, without the stages', async () => {
		const { sync, server } = setup({ rules: { rules: RULES, found: true, invalid: null } });

		expect((await sync.execute()).status).toEqual({ kind: 'synced' });
		await sync.execute();

		expect(server.told).toEqual([{ what: 'rules', value: PLAYED }]);
		expect(server.game.rules).toEqual(PLAYED);
	});

	it('are not told when they already play, whatever the order of their fields, nor for the stages alone', async () => {
		const reordered = Object.fromEntries(Object.entries(PLAYED).reverse()) as unknown as typeof PLAYED;
		const stages = { ...DEFAULT_RULES.stages, disciple: { ...DEFAULT_RULES.stages.disciple, books: 99 } };
		const { sync, server } = setup({ state: aServerState({ skills: [locked()], rules: reordered }), rules: { rules: { ...RULES, stages }, found: true, invalid: null } });

		await sync.execute();

		expect(server.told).toEqual([]);
	});

	it('stay as they are when there is no note: it may not have reached this device', async () => {
		const { sync, server } = setup({ state: aServerState({ skills: [locked()], rules: PLAYED }), rules: { rules: DEFAULT_RULES, found: false, invalid: null } });

		await sync.execute();

		expect(server.told).toEqual([]);
	});

	it('stay as they are while the note has a mistake, which is shown', async () => {
		const invalid = { path: 'Dromos/Rules.md', fields: ['xp.todo.easy'] };
		const { sync, server } = setup({ rules: { rules: RULES, found: true, invalid } });

		expect(await sync.execute()).toMatchObject({ status: { kind: 'synced' }, invalidRules: invalid });
		expect(server.told).toEqual([]);
	});
});

describe('SyncGame: what it announces, once (H3 S8)', () => {
	const LEVEL_2 = aServerCharacter({ xp: 110, level: 2, xpIntoLevel: 10, xpToNext: 283 });
	const bonus = (level: number, gold: number) => ({ day: TODAY, kind: 'bonus', what: `Level ${level}`, gold, level, offer: null, taskId: null, taskDay: null }) as const;

	it('announces nothing of the first game a device hears of', async () => {
		const { sync, state } = setup({ state: aServerState({ character: LEVEL_2, skills: [owned({ level: 3 })] }) });

		expect((await sync.execute()).events).toEqual([]);
		expect(state.takeAnnouncements()).toEqual([]);
	});

	it('announces the levels somebody else reached, also between two sessions, and not again', async () => {
		const { sync, reopen, server } = setup({ state: aServerState({ skills: [owned()] }) });
		await sync.execute();
		play(server, { character: LEVEL_2, skills: [owned({ level: 2, xp: 110 })] });

		const later = reopen();
		expect((await later.sync.execute()).events).toEqual([
			{ kind: 'character-level', level: 2 },
			{ kind: 'skill-level', skillId: 'lector', name: 'Lector', level: 2, rank: null, rankChanged: false },
		]);

		expect((await reopen().sync.execute()).events).toEqual([]);
	});

	it('announces the unlock it decides, and keeps the events until they are dismissed', async () => {
		const { sync, state, server } = setup();
		await sync.execute();
		play(server, { skills: [locked(2)] });

		expect((await sync.execute()).events).toEqual([{ kind: 'skill-unlocked', skillId: 'lector', name: 'Lector' }]);
		expect((await sync.execute()).events).toHaveLength(1);
		expect(kinds(state.takeAnnouncements())).toEqual(['skill-unlocked']);

		state.dismissEvents();
		expect((await sync.execute()).events).toEqual([]);
		expect(state.takeAnnouncements()).toEqual([]);
	});

	it('does not celebrate the levels that new rules moved', async () => {
		const { sync, rules, server } = setup({ state: aServerState({ skills: [owned()] }) });
		await sync.execute();
		const putRules = server.putRules.bind(server);
		vi.spyOn(server, 'putRules').mockImplementation(async (value) => {
			await putRules(value);
			play(server, { character: LEVEL_2 });
		});
		rules.result = { rules: { ...DEFAULT_RULES, characterCurve: { base: 10, exponent: 1 } }, found: true, invalid: null };

		expect(await sync.execute()).toMatchObject({ character: { level: 2 }, events: [] });
	});

	it('tells the gold the server paid for each new level, only as a toast', async () => {
		const { sync, state, server } = setup();
		await sync.execute();
		expect(server.asked.some((question) => question.startsWith('purse'))).toBe(false);
		play(server, { character: { ...LEVEL_2, level: 3 } });
		server.gold = { offersBought: [], entries: [bonus(1, 10), bonus(2, 20), { ...bonus(3, 30), kind: 'purchase' }, bonus(3, 30), bonus(4, 40)] };

		expect(kinds((await sync.execute()).events)).toEqual(['character-level']);
		expect(state.takeAnnouncements()).toEqual([
			{ kind: 'character-level', level: 3 },
			{ kind: 'level-bonus', level: 2, gold: 20 },
			{ kind: 'level-bonus', level: 3, gold: 30 },
		]);
	});

	it('does not tell the gold of a level that was lost and reached again: it was paid once', async () => {
		const { sync, state, server } = setup({ state: aServerState({ skills: [locked()], character: LEVEL_2 }) });
		server.gold = { offersBought: [], entries: [bonus(2, 20)] };
		await sync.execute();
		play(server, { character: aServerCharacter({ xp: 90, xpIntoLevel: 90 }) });
		await sync.execute();
		play(server, { character: LEVEL_2 });
		await sync.execute();

		expect(state.takeAnnouncements()).toEqual([{ kind: 'character-level', level: 2 }]);
	});

	it('announces the level also when the gold cannot be asked', async () => {
		const { sync, state, server } = setup();
		await sync.execute();
		play(server, { character: LEVEL_2 });
		vi.spyOn(server, 'purse').mockRejectedValue(new GameServerError('offline'));

		expect((await sync.execute()).status).toEqual({ kind: 'synced' });
		expect(kinds(state.takeAnnouncements())).toEqual(['character-level']);
	});
});
