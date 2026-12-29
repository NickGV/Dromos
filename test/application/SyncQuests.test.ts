import { describe, expect, it } from 'vitest';
import { PendingPlays, QuestState, SyncQuests, type SyncStatus } from '../../src/application';
import { GameServerError, type GameServerFailure, type ServerState } from '../../src/ports';
import { aServedGame, aServerDaily, aServerHabit, aServerState, aServerTodo, NOW } from '../fakes/serverGame';

const STATE = aServerState({ tasks: [aServerDaily('d1'), aServerTodo('t1')] });

function setup(state: ServerState = STATE) {
	const served = aServedGame(state);
	const open = ({ configured = true } = {}) => {
		const quests = new QuestState();
		return { quests, sync: new SyncQuests({ game: served.reopen(), clock: served.clock, state: quests, plays: new PendingPlays(), isConfigured: () => configured }) };
	};
	return { ...served, ...open(), open };
}

const ids = (snapshot: { quests: readonly { id: string }[] | null }) => snapshot.quests?.map(({ id }) => id);

const FAILURES: ReadonlyArray<readonly [string, unknown, SyncStatus]> = [
	['a failure without a type', new TypeError('boom'), { kind: 'error' }],
	['too many requests, with the wait', new GameServerError('rate-limited', { retryAfterSeconds: 42 }), { kind: 'rate-limited', retryAfterSeconds: 42 }],
	['too many requests, without it', new GameServerError('rate-limited'), { kind: 'rate-limited', retryAfterSeconds: null }],
	...(
		[
			['offline', 'offline'],
			['unauthorized', 'unauthorized'],
			['forbidden', 'unauthorized'],
			['bad-address', 'unauthorized'],
			['unavailable', 'error'],
			['unexpected', 'error'],
			['not-found', 'error'],
			['conflict', 'error'],
			['not-valid', 'error'],
		] as const satisfies readonly (readonly [GameServerFailure, SyncStatus['kind']])[]
	).map(([failure, kind]) => [failure, new GameServerError(failure), { kind }] as const),
];

describe('QuestState', () => {
	it('starts idle, with no quests and no sync time', () => {
		expect(new QuestState().snapshot()).toEqual({ quests: null, yesterday: [], habits: [], lastSyncedAt: null, status: { kind: 'idle' } });
	});
});

describe('SyncQuests: success', () => {
	it('stores the quests of the server, the sync time and the synced status', async () => {
		const { server, quests, sync } = setup();

		const snapshot = await sync.execute();

		expect(ids(snapshot)).toEqual(['d1', 't1']);
		expect(snapshot).toMatchObject({ lastSyncedAt: NOW, status: { kind: 'synced' } });
		expect(quests.snapshot()).toEqual(snapshot);
		expect(server.asked).toEqual(['state']);
	});

	it('returns the sync in flight to an overlapping call, and asks again after it', async () => {
		const { server, sync } = setup();

		const first = sync.execute();
		expect(sync.execute()).toBe(first);
		await first;
		await sync.execute();

		expect(server.asked).toEqual(['state', 'state']);
	});
});

describe('SyncQuests: what the device remembers (H3 S5)', () => {
	it('reports syncing while the request is pending, with nothing on the first time', async () => {
		const { quests, sync } = setup();

		const pending = sync.execute();

		expect(quests.snapshot()).toEqual({ quests: null, yesterday: [], habits: [], lastSyncedAt: null, status: { kind: 'syncing' } });
		await pending;
	});

	it('shows the last quests at once on the next start, with their hour, and then the answer', async () => {
		const { server, sync, open } = setup();
		await sync.execute();
		const { quests, sync: later } = open();
		server.game = { ...STATE, version: 2, tasks: [aServerTodo('t2')] };

		const pending = later.execute();

		expect(quests.snapshot()).toMatchObject({ lastSyncedAt: NOW, status: { kind: 'syncing' } });
		expect(ids(quests.snapshot())).toEqual(['d1', 't1']);
		expect(ids(await pending)).toEqual(['t2']);
	});

	it('takes them away when the settings are of another account', async () => {
		const { server, settings, quests, sync } = setup();
		await sync.execute();
		settings.account = 'someone';
		server.failure = new GameServerError('offline');

		const pending = sync.execute();

		expect(quests.snapshot().quests).toBeNull();
		expect(await pending).toEqual({ quests: null, yesterday: [], habits: [], lastSyncedAt: null, status: { kind: 'offline' } });
	});

	it('asks nothing while the server is not set', async () => {
		const { server, open } = setup();

		expect(await open({ configured: false }).sync.execute()).toEqual({ quests: null, yesterday: [], habits: [], lastSyncedAt: null, status: { kind: 'not-configured' } });
		expect(server.asked).toEqual([]);
	});
});

describe('SyncQuests: failures', () => {
	it.each(FAILURES)('says %s and keeps the quests and time of before', async (_label, failure, status) => {
		const { server, sync } = setup();
		await sync.execute();
		server.failure = failure as Error;

		const snapshot = await sync.execute();

		expect(ids(snapshot)).toEqual(['d1', 't1']);
		expect(snapshot).toMatchObject({ lastSyncedAt: NOW, status });
	});

	it('has no quests when the first sync fails', async () => {
		const { server, sync } = setup();
		server.failure = new GameServerError('offline');

		expect(await sync.execute()).toEqual({ quests: null, yesterday: [], habits: [], lastSyncedAt: null, status: { kind: 'offline' } });
	});
});

describe('SyncQuests: habits (H3 S12)', () => {
	it('tells each habit with the gold it gives and takes', async () => {
		const { game, clock } = aServedGame(aServerState({ habits: [aServerHabit('h1', { title: 'Water', down: false }), aServerHabit('h2', { title: 'Phone', up: false })] }));
		const state = new QuestState();
		await new SyncQuests({ game, clock, state, plays: new PendingPlays(), isConfigured: () => true }).execute();

		expect(state.snapshot().habits).toEqual([{ id: 'h1', title: 'Water', up: 1, down: null }, { id: 'h2', title: 'Phone', up: null, down: 5 }]);
	});
});
