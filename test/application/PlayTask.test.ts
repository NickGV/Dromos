import { describe, expect, it } from 'vitest';
import { PlayTask, QuestState, SyncQuests } from '../../src/application';
import { GameServerError, type ServerState, type TaskPlay } from '../../src/ports';
import { aServedGame, aServerDaily, aServerHabit, aServerState, aServerTodo, TODAY } from '../fakes/serverGame';

const ITEMS = [{ id: 'a', title: 'One', done: false }, { id: 'b', title: 'Two', done: true }];
const STATE = aServerState({ version: 5, tasks: [aServerDaily('d1', { title: 'Read' }), aServerTodo('t1', { title: 'Call', checklist: ITEMS })] });
const COMPLETE: TaskPlay = { kind: 'complete', taskId: 'd1', day: TODAY };

async function setup(state: ServerState = STATE) {
	const { server, game, clock, outbox } = aServedGame(state);
	const quests = new QuestState();
	const sync = new SyncQuests({ game, clock, state: quests, outbox, isConfigured: () => true });
	const playTask = new PlayTask({ outbox, quests: sync });
	await sync.execute();
	const shown = () => (quests.snapshot().quests ?? []).map(({ id, completed }) => `${id} ${completed ? 'done' : 'open'}`);
	return { server, game, outbox, quests, sync, playTask, shown };
}

describe('PlayTask (H3 S12)', () => {
	it('shows it done at once, and says what came of it when the server answers', async () => {
		const { server, playTask, shown } = await setup();
		server.moves = { xp: 5, gold: 1, streak: 3 };

		const pending = playTask.execute(COMPLETE);

		expect(shown()).toEqual(['d1 done', 't1 open']);
		expect(await pending).toEqual({ kind: 'played', play: COMPLETE, title: 'Read', xp: 5, gold: 1, streak: 3 });
		expect(shown()).toEqual(['d1 done', 't1 open']);
		expect(server.sent).toEqual([{ write: COMPLETE, key: 'key-1' }]);
	});

	it('keeps it done when a sync that asked before it answers after it', async () => {
		const { sync, playTask, shown, server } = await setup();
		const old = sync.execute();
		const played = playTask.execute(COMPLETE);
		await Promise.all([old, played]);

		expect(shown()).toEqual(['d1 done', 't1 open']);

		// What another device undid later is what counts.
		server.game = { ...STATE, version: 7 };
		await sync.execute();
		expect(shown()).toEqual(['d1 open', 't1 open']);
	});

	it('takes it back, also a to-do done today', async () => {
		const { playTask, shown, server } = await setup();
		await playTask.execute({ kind: 'complete', taskId: 't1', day: TODAY });
		expect(shown()).toEqual(['d1 open', 't1 done']);

		await playTask.execute({ kind: 'undo', taskId: 't1', day: TODAY });

		expect(shown()).toEqual(['d1 open', 't1 open']);
		expect(server.sent.map(({ key }) => key)).toEqual(['key-1', 'key-2']);
	});

	it('ticks a subtask', async () => {
		const { playTask, quests } = await setup();
		const items = () => quests.snapshot().quests?.[1]?.checklist?.items?.map(({ completed }) => completed);

		await playTask.execute({ kind: 'tick', taskId: 't1', itemId: 'a' });
		expect(items()).toEqual([true, true]);
		await playTask.execute({ kind: 'untick', taskId: 't1', itemId: 'b' });
		expect(items()).toEqual([true, false]);
	});

	it('marks a daily of yesterday, and leaves today as it was', async () => {
		const { playTask, quests, shown } = await setup(aServerState({ tasks: [aServerDaily('d1')] }));
		expect(quests.snapshot().yesterday.map(({ id }) => id)).toEqual(['d1']);

		await playTask.execute({ kind: 'complete', taskId: 'd1', day: '2026-11-09' });

		expect(quests.snapshot().yesterday).toEqual([]);
		expect(shown()).toEqual(['d1 open']);
	});

	it('sends them one at a time, in the order they were made', async () => {
		const { playTask, server, shown } = await setup();
		const undo: TaskPlay = { ...COMPLETE, kind: 'undo' };

		const both = [playTask.execute(COMPLETE), playTask.execute(undo)];

		expect(shown()).toEqual(['d1 open', 't1 open']);
		expect(playTask.isBusy()).toBe(true);
		await Promise.all(both);
		expect(server.sent.map(({ write }) => write)).toEqual([COMPLETE, undo]);
		expect(playTask.isBusy()).toBe(false);
	});

	it.each([
		[new GameServerError('conflict', { reason: 'day_closed' }), { kind: 'refused', reason: 'day-closed' }],
		[new GameServerError('conflict', { reason: 'day_not_allowed' }), { kind: 'refused', reason: 'day-closed' }],
		[new GameServerError('conflict', { reason: 'before_created' }), { kind: 'refused', reason: 'before-created' }],
		[new GameServerError('not-found'), { kind: 'refused', reason: 'gone' }],
		[new GameServerError('forbidden'), { kind: 'refused', reason: 'forbidden' }],
		[new Error('boom'), { kind: 'refused', reason: 'not-valid' }],
	])('puts it back as it was after %s, and says why', async (failure, outcome) => {
		const { playTask, server, shown } = await setup();
		server.failure = failure;

		expect(await playTask.execute(COMPLETE)).toEqual({ ...outcome, play: COMPLETE, title: 'Read' });

		expect(shown()).toEqual(['d1 open', 't1 open']);
		expect(playTask.isBusy()).toBe(false);
	});

	it('leaves it done without a connection, and takes it back there too (H3 S13)', async () => {
		const { playTask, server, shown, quests } = await setup();
		server.failure = new GameServerError('offline');

		expect(await playTask.execute(COMPLETE)).toEqual({ kind: 'waiting', status: { kind: 'offline' }, play: COMPLETE, title: 'Read' });
		expect(shown()).toEqual(['d1 done', 't1 open']);
		expect(quests.snapshot().waiting).toBe(1);
		expect(playTask.isBusy()).toBe(false);

		await playTask.execute({ ...COMPLETE, kind: 'undo' });
		expect(shown()).toEqual(['d1 open', 't1 open']);
		expect(quests.snapshot().waiting).toBe(2);
	});

	it('is ahead of the game this device knows until a state brings it', async () => {
		const { playTask, sync } = await setup();
		expect(playTask.isAhead()).toBe(false);

		await playTask.execute(COMPLETE);
		expect(playTask.isAhead()).toBe(true);

		await sync.execute();
		expect(playTask.isAhead()).toBe(false);
	});
});

describe('PlayTask: habits (H3 S12)', () => {
	const HABITS = aServerState({ habits: [aServerHabit('h1', { title: 'Water' })] });
	const DOWN: TaskPlay = { kind: 'down', taskId: 'h1', day: TODAY };

	it('scores one as many times as it is asked, each with its own key', async () => {
		const { server, playTask } = await setup(HABITS);
		server.moves = { xp: 0, gold: -5, streak: 0 };

		expect(await playTask.execute(DOWN)).toEqual({ kind: 'played', play: DOWN, title: 'Water', xp: 0, gold: -5, streak: 0 });
		await playTask.execute(DOWN);

		expect(server.sent).toEqual([{ write: DOWN, key: 'key-1' }, { write: DOWN, key: 'key-2' }]);
	});

	it('says when another device took that direction away', async () => {
		const { server, playTask } = await setup(HABITS);
		server.failure = new GameServerError('conflict', { reason: 'direction_not_allowed' });

		expect(await playTask.execute(DOWN)).toMatchObject({ kind: 'refused', reason: 'direction' });
	});
});
