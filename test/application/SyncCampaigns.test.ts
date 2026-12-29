import { describe, expect, it, vi } from 'vitest';
import { CampaignState } from '../../src/application/CampaignState';
import { SyncCampaigns } from '../../src/application/SyncCampaigns';
import type { Area, Campaign } from '../../src/domain';
import { GameServerError, type ServerState, type ServerTask } from '../../src/ports';
import { area, campaign, habit, phase, task } from '../domain/campaign/campaignFixtures';
import { InMemoryAreaRepository } from '../fakes/InMemoryAreaRepository';
import { InMemoryCampaignRepository } from '../fakes/InMemoryCampaignRepository';
import { aServedGame, aServerDaily, aServerState, aServerTodo, NOW, taskId } from '../fakes/serverGame';

const [T1, T2, T3, D1, D2, D3] = [1, 2, 3, 11, 12, 13].map(taskId) as [string, string, string, string, string, string];
const PATH = 'P/Kairos/README.md';
const BIBLIOTHEKE = '03 - Areas/Bibliotheke/Archeion - Bibliotheke.md';

const kairos = (overrides: Partial<Campaign> = {}): Campaign =>
	campaign({ path: PATH, phases: [phase('mvp', 'active')], tasks: [task('a', 'mvp', { habiticaId: T1 }), task('b', 'mvp', { habiticaId: T2 }), task('c', 'mvp')], ...overrides });
const salto = (): Campaign => campaign({ path: 'P/Salto/README.md', tasks: [task('Report', null, { habiticaId: T1 })], habits: [habit('Walk', { habiticaId: D1 }), habit('Unsent')] });
const bibliotheke = (): Area => area({ path: BIBLIOTHEKE, habits: [habit('Read 10 minutes', { habiticaId: D2 }), habit('Reread notes')] });

/** `a` was done some days ago, so the state does not have it; `b` is open. */
const DONE = aServerTodo(T1, { doneOn: '2026-10-30' });
const OPEN = aServerTodo(T2, { title: 'b' });

interface Options {
	readonly campaigns?: Campaign[];
	readonly areas?: Area[];
	readonly tasks?: ServerState['tasks'];
	readonly otherTasks?: readonly ServerTask[];
}

function setup({ campaigns = [kairos()], areas: areaList = [], tasks = [OPEN], otherTasks = [DONE] }: Options = {}) {
	const served = aServedGame(aServerState({ tasks }));
	served.server.otherTasks = otherTasks;
	const settings = Object.assign(served.settings, { configured: true });
	const repository = new InMemoryCampaignRepository(campaigns);
	const areas = new InMemoryAreaRepository(areaList);
	/** Obsidian opened again on this device. */
	const reopen = () => {
		const state = new CampaignState();
		return { state, sync: new SyncCampaigns({ repository, areas, game: served.reopen(), clock: served.clock, state, isConfigured: () => settings.configured }) };
	};
	return { ...served, settings, repository, areas, ...reopen(), reopen };
}

const completed = (campaigns: readonly Campaign[] | null): boolean[] => campaigns?.[0]?.tasks.map((item) => item.completed) ?? [];
const streaks = (list: readonly (Campaign | Area)[] | null) => list?.map(({ habits }) => habits.map(({ streak }) => streak));
const tasksAsked = (asked: readonly string[]) => asked.filter((question) => question.startsWith('tasks'));

describe('SyncCampaigns: the linked tasks of the campaigns (H3 S9)', () => {
	it('starts idle with no campaigns', () => {
		expect(setup().state.snapshot()).toEqual({ campaigns: null, areas: null, issues: [], lastSyncedAt: null, status: { kind: 'idle' } });
	});

	it('lists the campaigns with the status of their tasks, and asks only for those the state does not have', async () => {
		const { sync, server } = setup();

		const snapshot = await sync.execute();

		expect(snapshot).toMatchObject({ status: { kind: 'synced' }, lastSyncedAt: NOW, issues: [], areas: [] });
		expect(completed(snapshot.campaigns)).toEqual([true, false, false]);
		expect(snapshot.campaigns?.[0]?.tasks[0]?.completedOn).toBe('2026-10-30');
		expect(server.asked).toEqual(['state', `tasks ${T1}`]);
	});

	it('puts the streak on the linked habits', async () => {
		const { sync, server } = setup({ campaigns: [salto()], tasks: [aServerTodo(T1), aServerDaily(D1, { streak: 12 })] });

		expect(streaks((await sync.execute()).campaigns)).toEqual([[12, null]]);
		expect(server.asked).toEqual(['state']);
	});

	it('flags what was deleted, and what the server does not have, and knows their ids', async () => {
		const { sync } = setup({ campaigns: [kairos(), salto()], tasks: [], otherTasks: [aServerTodo(T2, { deletedOn: '2026-11-02' }), aServerTodo(T1)] });

		const snapshot = await sync.execute();

		expect(snapshot.issues).toEqual([
			{ campaignPath: PATH, taskTitle: 'b', kind: 'habitica-task-deleted' },
			{ campaignPath: 'P/Salto/README.md', taskTitle: 'Walk', kind: 'habitica-task-deleted' },
		]);
		expect([T1, T2, D1, T3].map((id) => sync.isDeleted(id))).toEqual([false, true, true, false]);
		expect(sync.isDeleted(T2.toUpperCase())).toBe(true);
	});

	it('takes a to-do done long ago for completed, never for deleted (ADR-021)', async () => {
		const { sync } = setup();

		expect((await sync.execute()).issues).toEqual([]);
		expect(sync.isDeleted(T1)).toBe(false);
	});

	it('never asks for an id that is not one, which would spoil the question, and flags it as missing', async () => {
		const { sync, server } = setup({ campaigns: [kairos({ tasks: [task('a', 'mvp', { habiticaId: '[invalid]' }), task('b', 'mvp', { habiticaId: T1.toUpperCase() })] })] });

		const snapshot = await sync.execute();

		expect(tasksAsked(server.asked)).toEqual([`tasks ${T1}`]);
		expect(snapshot).toMatchObject({ status: { kind: 'synced' }, issues: [{ campaignPath: PATH, taskTitle: 'a', kind: 'habitica-task-missing' }] });
		expect(completed(snapshot.campaigns)).toEqual([false, true]);
		expect(sync.isDeleted('[invalid]')).toBe(false);
	});

	it('reads the vault on every sync, so a hand edit shows up', async () => {
		const { sync, repository } = setup();
		await sync.execute();
		Object.assign(repository, { campaigns: [campaign({ title: 'New', tasks: [] })] });

		expect((await sync.execute()).campaigns?.[0]?.title).toBe('New');
	});

	it('reads `syncing` as soon as it starts and runs one sync for concurrent calls', async () => {
		const { sync, server, state } = setup();

		const running = sync.execute();
		expect(sync.execute()).toBe(running);
		expect(state.snapshot().status).toEqual({ kind: 'syncing' });
		await running;

		expect(server.asked).toHaveLength(2);
	});
});

describe('SyncCampaigns: what this device remembers (H3 S5)', () => {
	it('shows the notes with the last answer before the server gives a new one, also in a later session', async () => {
		const { sync, reopen, server } = setup();
		await sync.execute();
		server.game = { ...server.game, version: 2, tasks: [] };
		server.otherTasks = [DONE, { ...OPEN, doneOn: '2026-11-10' }];
		const later = reopen();
		const shown: unknown[] = [];

		const snapshot = await later.sync.execute(() => shown.push(later.state.snapshot()));

		expect(shown).toMatchObject([{ status: { kind: 'syncing' }, lastSyncedAt: NOW, campaigns: [{ tasks: [{ completed: true }, { completed: false }, { completed: false }] }] }]);
		expect(completed(snapshot.campaigns)).toEqual([true, true, false]);
	});

	it.each([
		[new GameServerError('offline'), { kind: 'offline' }],
		[new GameServerError('unauthorized'), { kind: 'unauthorized' }],
		[new GameServerError('rate-limited', { retryAfterSeconds: 8 }), { kind: 'rate-limited', retryAfterSeconds: 8 }],
		[new GameServerError('unavailable'), { kind: 'error' }],
	] as const)('keeps the last progress and what was deleted when the server does not answer (%s)', async (failure, status) => {
		const { sync, server } = setup({ campaigns: [salto()], tasks: [aServerTodo(T1)] });
		const good = await sync.execute();
		server.failure = failure;

		expect(await sync.execute()).toEqual({ ...good, status });
		expect(good.issues).toHaveLength(1);
		expect(sync.isDeleted(D1)).toBe(true);
	});

	it('shows the part that was answered when the rest fails', async () => {
		const { sync, server } = setup({ campaigns: [kairos(), salto()], tasks: [OPEN, aServerDaily(D1, { streak: 3 })] });
		await sync.execute();
		server.game = { ...server.game, version: 2, tasks: [OPEN, aServerDaily(D1, { streak: 4 })] };
		vi.spyOn(server, 'tasks').mockRejectedValue(new GameServerError('offline'));

		const snapshot = await sync.execute();

		expect(snapshot.status).toEqual({ kind: 'offline' });
		expect(completed(snapshot.campaigns)).toEqual([true, false, false]);
		expect(streaks(snapshot.campaigns)).toEqual([[], [4, null]]);
	});

	it('shows the campaigns without asking when there is no server in the settings', async () => {
		const { sync, server, settings } = setup();
		settings.configured = false;

		expect(await sync.execute()).toMatchObject({ status: { kind: 'not-configured' }, lastSyncedAt: null, campaigns: [{ path: PATH }] });
		expect(server.asked).toEqual([]);
	});

	it('shows nothing of the tasks of the account that was there before', async () => {
		const { sync, server, settings } = setup();
		await sync.execute();
		settings.account = 'other';
		server.failure = new GameServerError('offline');

		const snapshot = await sync.execute();

		expect(snapshot.lastSyncedAt).toBeNull();
		expect(completed(snapshot.campaigns)).toEqual([false, false, false]);
		expect(sync.openTodos()).toBeNull();
	});
});

describe('SyncCampaigns: the vault', () => {
	it('answers `error` and keeps the list when a note cannot be read, and asks nothing', async () => {
		const { sync, repository, server } = setup();
		await sync.execute();
		const before = server.asked.length;
		repository.listActive = () => Promise.reject(new Error('vault down'));

		expect(await sync.execute()).toMatchObject({ status: { kind: 'error' }, campaigns: [{ path: PATH }] });
		expect((await sync.reload()).status).toEqual({ kind: 'error' });
		expect(server.asked).toHaveLength(before);
	});

	it('answers `error` when the areas cannot be read, like the campaigns', async () => {
		const { sync, areas } = setup();
		areas.listAreas = () => Promise.reject(new Error('vault down'));

		expect((await sync.execute()).status).toEqual({ kind: 'error' });
	});

	it('reloads the notes with no request, keeping the status and what is known of the tasks', async () => {
		const { sync, server, repository, areas, state } = setup({ areas: [bibliotheke()], tasks: [OPEN, aServerDaily(D2, { streak: 6 })] });
		await sync.execute();
		const before = server.asked.length;
		await repository.linkHabiticaId(PATH, 'c', T2);
		await areas.linkHabitHabiticaId(BIBLIOTHEKE, 'Reread notes', D3);

		const snapshot = await sync.reload();

		expect(server.asked).toHaveLength(before);
		expect(snapshot).toMatchObject({ status: { kind: 'synced' }, lastSyncedAt: NOW });
		expect(completed(snapshot.campaigns)).toEqual([true, false, false]);
		expect(snapshot.areas?.[0]?.habits.map(({ habiticaId, streak }) => [habiticaId, streak])).toEqual([
			[D2, 6],
			[D3, null],
		]);
		expect(state.snapshot()).toBe(snapshot);
	});

	it('does not start a second read while a sync is running', async () => {
		const { sync } = setup();

		const running = sync.execute();

		expect(await sync.reload()).toBe(await running);
	});
});

describe('SyncCampaigns: the habits of the reading areas (ADR-017, S4)', () => {
	it('puts the streak on them, asked together with the campaigns', async () => {
		const { sync, server } = setup({ areas: [bibliotheke()] });
		server.otherTasks = [DONE, aServerDaily(D2, { streak: 6 })];

		const snapshot = await sync.execute();

		expect(tasksAsked(server.asked)).toEqual([`tasks ${T1} ${D2}`]);
		expect(streaks(snapshot.areas)).toEqual([[6, null]]);
	});

	it('are only those whose skills, their own or else those of their area, include lector; the snapshot carries every area', async () => {
		const learnings = area({ path: 'L', title: 'Learnings', skills: ['lector'], habits: [habit('Review', { habiticaId: D1, skills: ['estudiante'] }), habit('Read an article', { habiticaId: D2 })] });
		const bible = area({ path: 'B', title: 'Bible', skills: ['teologo'], habits: [habit('Pray', { habiticaId: T3 }), habit('Read the Bible', { habiticaId: D3, skills: ['lector'] })] });
		const { sync, server } = setup({ campaigns: [], areas: [bible, learnings], tasks: [] });

		const snapshot = await sync.execute();

		expect(tasksAsked(server.asked)).toEqual([`tasks ${D3} ${D2}`]);
		expect(snapshot.areas?.map(({ title }) => title)).toEqual(['Bible', 'Learnings']);
		expect(snapshot.issues).toEqual([
			{ campaignPath: 'B', taskTitle: 'Read the Bible', kind: 'habitica-task-deleted' },
			{ campaignPath: 'L', taskTitle: 'Read an article', kind: 'habitica-task-deleted' },
		]);
	});
});

describe('SyncCampaigns: the open to-dos a task can link (link-existing-todo S5)', () => {
	it('are those of the last game, in the order of the server, the linked ones too', async () => {
		const { sync, server, reopen } = setup({ tasks: [aServerTodo(T3, { title: 'Other' }), aServerDaily(D1), OPEN, aServerTodo(T1, { doneOn: '2026-11-10' })] });
		expect(sync.openTodos()).toBeNull();

		await sync.execute();
		server.failure = new GameServerError('offline');
		await sync.execute();

		const open = [
			{ habiticaId: T3, title: 'Other' },
			{ habiticaId: T2, title: 'b' },
		];
		expect(sync.openTodos()).toEqual(open);
		expect(reopen().sync.openTodos()).toEqual(open);
	});

	it('show their state as soon as they are linked, with no request', async () => {
		const checklist = [{ id: 'x', title: 'One', done: true }, { id: 'y', title: 'Two', done: false }];
		const { sync, server, repository } = setup({ tasks: [OPEN, aServerTodo(T3, { checklist })] });
		await sync.execute();
		const before = server.asked.length;
		await repository.linkHabiticaId(PATH, 'c', T3);

		expect((await sync.reload()).campaigns?.[0]?.tasks[2]).toMatchObject({ habiticaId: T3, completed: false, checklist: { done: 1, total: 2 } });
		expect(server.asked).toHaveLength(before);
	});
});
