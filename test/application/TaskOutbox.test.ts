import { describe, expect, it } from 'vitest';
import { GameServerError, type ServerState, type TaskPlay, type TaskWrite } from '../../src/ports';
import { aServedGame, aServerDaily, aServerHabit, aServerState, aServerTodo, taskId, TODAY } from '../fakes/serverGame';

const STATE = aServerState({ version: 5, tasks: [aServerDaily('d1', { title: 'Read', checklist: [{ id: 'a', title: 'Lamp', done: false }] }), aServerTodo('t1', { title: 'Call' })], habits: [aServerHabit('h1', { title: 'Water' })] });
const YESTERDAY = '2026-11-09';
const DAILY: TaskPlay = { kind: 'complete', taskId: 'd1', day: TODAY };
const TODO: TaskPlay = { kind: 'complete', taskId: 't1', day: TODAY };
const OFFLINE = new GameServerError('offline');

async function setup(state: ServerState = STATE) {
	const device = aServedGame(state);
	await device.game.state();
	device.server.asked.length = 0;
	const done = () => device.server.sent.map(({ write, key }) => `${write.kind} ${'task' in write ? write.task.id : write.taskId} ${key}`);
	return { ...device, done };
}

describe('TaskOutbox: with a connection (H3 S13)', () => {
	it('keeps a write on the device from before it is sent until it is answered', async () => {
		const { outbox, queue } = await setup();

		const pending = outbox.send(DAILY, 'Read');

		expect(queue.entries).toEqual([{ account: 'me', key: 'key-1', title: 'Read', write: DAILY }]);
		expect(await pending).toEqual({ kind: 'done', xp: 0, gold: 0, streak: 0 });
		expect(queue.entries).toEqual([]);
		expect(outbox.waiting()).toBe(0);
	});

	it('sends one at a time, in order, also one that comes as the last is answered', async () => {
		const { outbox, done, server } = await setup();
		let atOnce = 0;
		let most = 0;
		const send = server.send.bind(server);
		server.send = async (write, key) => {
			most = Math.max(most, (atOnce += 1));
			return send(write, key).finally(() => (atOnce -= 1));
		};

		const first = outbox.send(DAILY, 'Read').then(() => outbox.send({ ...DAILY, kind: 'undo' }, 'Read'));
		await Promise.all([first, outbox.send(TODO, 'Call')]);

		expect(done()).toEqual(['complete d1 key-1', 'complete t1 key-2', 'undo d1 key-3']);
		expect(most).toBe(1);
		expect(outbox.isBusy()).toBe(false);
	});
});

describe('TaskOutbox: without one (H3 S13)', () => {
	it('keeps them in order, with their key and their day, and says they wait', async () => {
		const { outbox, queue, server } = await setup();
		server.failure = OFFLINE;

		const outcomes = await Promise.all([outbox.send(DAILY, 'Read'), outbox.send(TODO, 'Call')]);

		expect(outcomes).toEqual([{ kind: 'waiting', status: { kind: 'offline' } }, { kind: 'waiting', status: { kind: 'offline' } }]);
		expect(queue.entries.map(({ key, write }) => [key, write])).toEqual([['key-1', DAILY], ['key-2', TODO]]);
		expect(outbox.waiting()).toBe(2);
		expect(outbox.isBusy()).toBe(false);
		// The second was not tried: it goes after the first or not at all.
		expect(server.asked).toEqual(['complete d1']);
	});

	it('goes out before the next state is asked, in another session too', async () => {
		const { outbox, queue, server, done, reopen } = await setup();
		server.failure = OFFLINE;
		await outbox.send(DAILY, 'Read');
		await outbox.send(TODO, 'Call');
		server.failure = null;
		server.asked.length = 0;

		const { game } = reopen();
		const state = await game.state();

		expect(server.asked).toEqual(['complete d1', 'complete t1', 'state']);
		expect(done()).toEqual(['complete d1 key-1', 'complete t1 key-2']);
		expect(state.version).toBe(7);
		expect(queue.entries).toEqual([]);
	});

	it('does once what arrived and was never heard of', async () => {
		const { outbox, server, done } = await setup();
		server.losesAnswers = true;
		expect(await outbox.send(DAILY, 'Read')).toMatchObject({ kind: 'waiting' });
		server.losesAnswers = false;

		await outbox.flush();

		expect(done()).toEqual(['complete d1 key-1']);
		expect(outbox.waiting()).toBe(0);
	});

	it('asks for the state all the same when they cannot go out', async () => {
		const { outbox, server, game } = await setup();
		server.refuses = (write) => (write.kind === 'complete' ? new GameServerError('unavailable') : null);
		await outbox.send(DAILY, 'Read');

		expect((await game.state()).version).toBe(5);
		expect(outbox.waiting()).toBe(1);
	});

	it.each([
		['offline', { kind: 'offline' }],
		['unauthorized', { kind: 'unauthorized' }],
		['rate-limited', { kind: 'rate-limited', retryAfterSeconds: null }],
		['unavailable', { kind: 'error' }],
		['unexpected', { kind: 'error' }],
	] as const)('waits after %s, which says nothing of the write', async (kind, status) => {
		const { outbox, server } = await setup();
		server.failure = new GameServerError(kind);

		expect(await outbox.send(DAILY, 'Read')).toEqual({ kind: 'waiting', status });
		expect(outbox.waiting()).toBe(1);
	});
});

describe('TaskOutbox: what the server refuses (H3 S13)', () => {
	it.each([
		[new GameServerError('not-found'), 'gone'],
		[new GameServerError('conflict', { reason: 'day_closed' }), 'day-closed'],
		[new GameServerError('conflict', { reason: 'before_created' }), 'before-created'],
		[new GameServerError('conflict', { reason: 'day_not_allowed' }), 'day-closed'],
		[new GameServerError('conflict', { reason: 'direction_not_allowed' }), 'direction'],
		[new GameServerError('conflict', { reason: 'idempotency_key_reused' }), 'not-valid'],
		[new GameServerError('not-valid'), 'not-valid'],
		[new GameServerError('forbidden'), 'forbidden'],
		[new GameServerError('bad-address'), 'no-server'],
		[new Error('boom'), 'not-valid'],
	] as const)('drops it after %s and tells the one who asked: %s', async (failure, reason) => {
		const { outbox, server, queue } = await setup();
		server.failure = failure;

		expect(await outbox.send(DAILY, 'Read')).toEqual({ kind: 'refused', reason });
		expect(queue.entries).toEqual([]);
		expect(outbox.takeRefused()).toEqual([]);
	});

	it('says it of the subtask when that is what may be gone', async () => {
		const { outbox, server } = await setup();
		server.failure = new GameServerError('not-found');

		expect(await outbox.send({ kind: 'tick', taskId: 'd1', itemId: 'a' }, 'Read')).toEqual({ kind: 'refused', reason: 'subtask-gone' });
	});

	it('keeps what waited when the key of the settings may only read: the key is what is wrong', async () => {
		const { outbox, server, done } = await setup();
		server.failure = OFFLINE;
		await outbox.send(DAILY, 'Read');
		server.failure = new GameServerError('forbidden');

		await outbox.flush();
		expect([outbox.waiting(), outbox.takeRefused()]).toEqual([1, []]);

		server.failure = null;
		await outbox.flush();
		expect(done()).toEqual(['complete d1 key-1']);
	});

	it('goes on with the rest, and keeps what was refused later until it is told, once', async () => {
		const { outbox, server, done, reopen } = await setup();
		server.failure = OFFLINE;
		await outbox.send(DAILY, 'Read');
		await outbox.send(TODO, 'Call');
		server.failure = null;
		server.refuses = (write) => ('taskId' in write && write.taskId === 'd1' ? new GameServerError('conflict', { reason: 'day_closed' }) : null);

		await reopen().game.state();

		expect(done()).toEqual(['complete t1 key-2']);
		const later = reopen().outbox;
		expect(later.waiting()).toBe(0);
		expect(later.takeRefused()).toEqual([{ account: 'me', title: 'Read', reason: 'day-closed' }]);
		expect(later.takeRefused()).toEqual([]);
	});

	it('takes as done a deletion of what is not there, and a creation that had arrived', async () => {
		const { outbox, server } = await setup();
		server.failure = new GameServerError('not-found');
		expect(await outbox.send({ kind: 'delete', taskId: 't1' }, 'Call')).toMatchObject({ kind: 'done' });
		server.failure = new GameServerError('conflict', { reason: 'id_taken' });
		expect(await outbox.send({ kind: 'create', task: { id: taskId(1), kind: 'todo', title: 'Run', notes: '', tags: [], checklist: [] } }, 'Run')).toMatchObject({ kind: 'done' });
	});
});

describe('TaskOutbox: past midnight (H3 S13)', () => {
	const notToday = (write: TaskWrite) => ('day' in write && write.day !== 'today' ? new GameServerError('conflict', { reason: 'day_not_allowed' }) : null);

	it('sends again as of today a to-do done the day before, which the server takes only so', async () => {
		const { outbox, server, queue } = await setup();
		server.failure = OFFLINE;
		await outbox.send({ ...TODO, day: YESTERDAY }, 'Call');
		server.failure = null;
		server.refuses = notToday;

		await outbox.flush();

		expect(server.sent).toEqual([{ write: { ...TODO, day: 'today' }, key: 'key-2' }]);
		expect(queue.entries).toEqual([]);
		expect(outbox.takeRefused()).toEqual([]);
	});

	it('counts as of today the score of a habit from before the server had it', async () => {
		const { outbox, server } = await setup();
		server.refuses = (write) => ('day' in write && write.day !== TODAY ? new GameServerError('conflict', { reason: 'before_created' }) : null);

		expect(await outbox.send({ kind: 'up', taskId: 'h1', day: YESTERDAY }, 'Water')).toMatchObject({ kind: 'done' });
		expect(server.sent).toEqual([{ write: { kind: 'up', taskId: 'h1', day: TODAY }, key: 'key-2' }]);
	});

	it('gives up on a score that is refused as of today too', async () => {
		const { outbox, server } = await setup();
		server.failure = new GameServerError('conflict', { reason: 'before_created' });

		expect(await outbox.send({ kind: 'up', taskId: 'h1', day: YESTERDAY }, 'Water')).toEqual({ kind: 'refused', reason: 'before-created' });
		expect(server.asked).toEqual(['up h1', 'up h1']);
	});

	it.each([
		['one that is deleted after it', 'd1', { kind: 'delete', taskId: 'd1' }],
		['one the server has not heard of', taskId(1), null],
	] as const)('never moves a daily to another day: %s', async (_which, id, after) => {
		const { outbox, server, done } = await setup();
		server.failure = OFFLINE;
		await outbox.send({ kind: 'create', task: { id: taskId(1), kind: 'daily', title: 'Stretch', notes: '', tags: [], checklist: [], weekdays: [1] } }, 'Stretch');
		await outbox.send({ kind: 'complete', taskId: id, day: YESTERDAY }, 'It');
		if (after) await outbox.send(after, 'It');
		server.failure = null;
		server.refuses = notToday;

		await outbox.flush();

		expect(outbox.takeRefused()).toEqual([{ account: 'me', title: 'It', reason: 'day-closed' }]);
		expect(done().filter((each) => each.startsWith('complete'))).toEqual([]);
	});

	it('leaves a daily with its day, and gives up on a to-do refused as of today', async () => {
		const { outbox, server } = await setup();
		server.refuses = notToday;
		expect(await outbox.send({ ...DAILY, day: YESTERDAY }, 'Read')).toEqual({ kind: 'refused', reason: 'day-closed' });

		server.failure = new GameServerError('conflict', { reason: 'day_not_allowed' });
		expect(await outbox.send(TODO, 'Call')).toEqual({ kind: 'refused', reason: 'day-closed' });
	});
});

describe('TaskOutbox: what is done and the game this device remembers does not hold (H3 S13)', () => {
	const doneOf = (state: ServerState | undefined) => state?.tasks.map((task) => (task.kind === 'daily' ? task.today.done : task.doneOn !== null));

	it('is still shown when the plugin is opened again before the game could be read', async () => {
		const { outbox, game, reopen } = await setup();
		await outbox.send(DAILY, 'Read');

		const later = reopen();

		expect(later.outbox.waiting()).toBe(0);
		expect(later.outbox.isAhead()).toBe(true);
		expect(doneOf(later.outbox.over(game.last()?.state ?? STATE))).toEqual([true, false]);

		await later.game.state();
		expect(later.outbox.isAhead()).toBe(false);
		expect(doneOf(later.outbox.over(STATE))).toEqual([false, false]);
	});

	it('is still shown after an answer that holds it and that the device did not keep', async () => {
		const { outbox, server } = await setup();
		await outbox.send(DAILY, 'Read');

		expect(outbox.over(server.game)).toEqual(server.game);

		expect(doneOf(outbox.over(STATE))).toEqual([true, false]);
	});
});

describe('TaskOutbox: of another account (H3 S13)', () => {
	it('neither shows nor sends them, and they go out with their own', async () => {
		const { outbox, server, settings, done } = await setup();
		server.failure = OFFLINE;
		await outbox.send(DAILY, 'Read');
		server.failure = null;

		settings.account = 'someone';
		await outbox.flush();
		expect([outbox.waiting(), done()]).toEqual([0, []]);
		expect(outbox.over(STATE)).toEqual(STATE);

		settings.account = 'me';
		await outbox.flush();
		expect(done()).toEqual(['complete d1 key-1']);
	});

	it('does not drop one for what the server of the other account said', async () => {
		const { outbox, server, settings, queue } = await setup();
		server.failure = new GameServerError('not-found');

		const pending = outbox.send(DAILY, 'Read');
		settings.account = 'someone';

		expect(await pending).toMatchObject({ kind: 'waiting' });
		expect(queue.entries).toHaveLength(1);
	});
});
