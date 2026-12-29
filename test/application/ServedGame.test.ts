import { beforeEach, describe, expect, it } from 'vitest';
import { ledgerFrom, purseFrom, stateFrom, tasksFrom } from '../../src/adapters/server/gameAnswers';
import { ServedGame } from '../../src/application/ServedGame';
import { GameServerError, type ServerLedgerRow, type ServerState, type ServerTask } from '../../src/ports';
import { FakeGameServer } from '../fakes/FakeGameServer';
import { FixedClock } from '../fakes/FixedClock';
import { aServedGame } from '../fakes/serverGame';
import { InMemoryGameMemory } from '../fakes/InMemoryGameMemory';
import { serverFixture } from '../fixtures/server';

const NOW = new Date('2026-12-02T15:00:00.000Z');
const LEDGER = 'ledger 2025-12-02 2026-12-02';

let state: ServerState;
let rows: ServerLedgerRow[];
let server: FakeGameServer;
let memory: InMemoryGameMemory;
let account: string;
let elapsed: number;

const open = () => new ServedGame({ server, memory, clock: new FixedClock(NOW, '2026-12-02'), account: () => account, now: () => elapsed, flush: () => null });

beforeEach(async () => {
	state = stateFrom(await serverFixture('state'));
	rows = ledgerFrom(await serverFixture('ledger'));
	server = new FakeGameServer(state, rows);
	memory = new InMemoryGameMemory();
	account = 'me';
	elapsed = 0;
});

describe('ServedGame.state (H3 S4)', () => {
	it('answers every screen of one sync with one request', async () => {
		const game = open();

		const answers = await Promise.all([game.state(), game.state(), game.ledger()]);
		elapsed = 4_999;
		await game.state();

		expect(answers[0]).toBe(state);
		expect(server.asked).toEqual(['state', LEDGER]);
	});

	it('asks again on a later sync, and at once after a change', async () => {
		const game = open();
		await game.state();
		elapsed = 5_000;
		await game.state();
		game.changed();
		await game.state();

		expect(server.asked).toEqual(['state', 'state', 'state']);
	});

	it('does not keep for the next one an answer that a change left old', async () => {
		const game = open();
		const old = game.state();
		game.changed();
		server.game = { ...state, version: 21 };
		const fresh = game.state();

		expect((await fresh).version).toBe(21);
		expect((await old).version).toBe(20);
		expect((await game.state()).version).toBe(21);
		expect(game.last()?.state.version).toBe(21);
		expect(server.asked).toEqual(['state', 'state']);
	});

	it('asks again after a failure, and keeps the last game', async () => {
		const game = open();
		await game.state();
		elapsed = 6_000;
		server.failure = new GameServerError('offline');

		await expect(game.state()).rejects.toBe(server.failure);
		expect(game.last()?.state).toBe(state);

		server.failure = null;
		await game.state();
		expect(server.asked).toHaveLength(3);
	});
});

describe('ServedGame.last (H3 S5)', () => {
	it('is what the device remembers, before anything is asked', async () => {
		await open().ledger();
		const asked = server.asked.length;

		expect(open().last()).toEqual({ state, readAt: NOW, ledger: { version: 20, rows }, purse: null, linked: null });
		expect(server.asked).toHaveLength(asked);
	});

	it('is nothing for another account, whose answers never mix with those of the first', async () => {
		const game = open();
		const pending = game.state();
		account = 'someone';
		await pending;

		expect(game.last()).toBeNull();
		server.game = { ...state, version: 3 };
		expect((await game.state()).version).toBe(3);
		account = 'me';
		expect(game.last()?.state.version).toBe(20);
	});
});

describe('ServedGame.ledger (H3 S6)', () => {
	it('asks for the last 366 days, and not again while the game has not changed', async () => {
		const game = open();

		expect(await game.ledger()).toEqual(rows);
		elapsed = 6_000;
		expect(await game.ledger()).toEqual(rows);
		expect(await open().ledger()).toEqual(rows);

		expect(server.asked.filter((question) => question !== 'state')).toEqual([LEDGER]);
	});

	it('asks again when the game has changed', async () => {
		const game = open();
		await game.ledger();
		elapsed = 6_000;
		server.game = { ...state, version: 21 };
		server.rows = rows.slice(1);

		expect(await game.ledger()).toEqual(rows.slice(1));
		expect(game.last()?.ledger).toEqual({ version: 21, rows: rows.slice(1) });
	});

	it('keeps the state and the ledger of before when only the ledger fails', async () => {
		const game = open();
		await game.ledger();
		elapsed = 6_000;
		server.game = { ...state, version: 21 };
		await game.state();
		server.failure = new GameServerError('unavailable');

		await expect(game.ledger()).rejects.toBe(server.failure);

		expect(game.last()).toMatchObject({ state: { version: 21 }, ledger: { version: 20 } });
	});
});

describe('ServedGame: the account changes in the settings while a part is on its way (H3 S5)', () => {
	it.each(['ledger', 'purse'] as const)('files the %s under neither account', async (part) => {
		const game = open();
		await game.state();
		const pending = game[part]();
		// The state is known, so the part is asked in the next step.
		account = 'someone';
		await pending;

		expect(game.last()).toBeNull();
		account = 'me';
		expect(game.last()?.[part]).toBeNull();
	});
});

describe('ServedGame.purse (H3 S11)', () => {
	it('asks for the last 366 days, once per version of the game', async () => {
		server.gold = purseFrom(await serverFixture('purse'));
		const game = open();

		const [purse] = await Promise.all([game.purse(), game.purse()]);
		expect(await open().purse()).toMatchObject(server.gold);
		game.changed();
		server.game = { ...state, version: 21 };
		await game.purse();

		expect(purse).toEqual(server.gold);
		expect(server.asked.filter((question) => question !== 'state')).toEqual(['purse 2025-12-02 2026-12-02', 'purse 2025-12-02 2026-12-02']);
	});
});

describe('ServedGame.tasks (H3 S9)', () => {
	const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
	const DELETED = 'aaaaaaaa-1111-4111-8111-111111111111';
	const asked = () => server.asked.filter((question) => question.startsWith('tasks'));
	let deleted: ServerTask;

	beforeEach(async () => {
		deleted = tasksFrom(await serverFixture('tasks'))[0] as ServerTask;
		server.otherTasks = [deleted];
	});

	it('answers those of the state without a request', async () => {
		const tasks = await open().tasks([id(1), id(3)]);

		expect([...tasks.values()]).toEqual([state.tasks[0], state.tasks[2]]);
		expect(asked()).toEqual([]);
	});

	it('asks for the rest, and remembers also the ones the server does not have', async () => {
		const first = await open().tasks([id(1), DELETED, id(99), DELETED]);
		const again = await open().tasks([id(99), DELETED]);

		expect([...first]).toEqual([
			[id(1), state.tasks[0]],
			[DELETED, deleted],
			[id(99), null],
		]);
		expect([...again]).toEqual([
			[id(99), null],
			[DELETED, deleted],
		]);
		expect(asked()).toEqual([`tasks ${DELETED} ${id(99)}`]);
	});

	it('asks again when the game has changed', async () => {
		const game = open();
		await game.tasks([DELETED]);
		game.changed();
		server.game = { ...state, version: 21 };
		await game.tasks([DELETED]);

		expect(asked()).toHaveLength(2);
	});

	it('asks for a hundred at a time', async () => {
		const ids = Array.from({ length: 101 }, (_, index) => id(1000 + index));

		expect((await open().tasks(ids)).size).toBe(101);
		expect(asked().map((question) => question.split(' ').length - 1)).toEqual([100, 1]);
	});

	it('keeps the answers of two questions made at once', async () => {
		const game = open();
		await Promise.all([game.tasks([DELETED]), game.tasks([id(99)])]);

		expect(game.lastTasks().get(DELETED)).toEqual(deleted);
		expect(game.lastTasks().get(id(99))).toBeNull();
		expect(game.lastTasks().has(id(98))).toBe(false);
	});

	it('says what this device last heard, the state over an older answer', async () => {
		const game = open();
		await game.tasks([DELETED]);
		elapsed = 6_000;
		const back = { ...(state.tasks[0] as ServerTask), id: DELETED } as (typeof state.tasks)[number];
		server.game = { ...state, version: 21, tasks: [back] };
		await game.state();

		expect(game.lastTasks().get(DELETED)).toBe(back);
	});
});

describe('ServedGame: what waits on the device goes first (H3 S13)', () => {
	it('asks once it is out, and once for everybody', async () => {
		const { server, game, outbox } = aServedGame();
		server.failure = new GameServerError('offline');
		await outbox.send({ kind: 'delete', taskId: 't1' }, 'Call');
		server.failure = null;
		server.asked.length = 0;

		const [one, other] = await Promise.all([game.state(), game.state()]);

		expect(server.asked).toEqual(['delete t1', 'state']);
		expect(one).toBe(other);
		expect(game.last()?.state).toBe(one);
	});
});
