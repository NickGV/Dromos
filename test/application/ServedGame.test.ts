import { beforeEach, describe, expect, it } from 'vitest';
import { ledgerFrom, stateFrom } from '../../src/adapters/server/gameAnswers';
import { ServedGame } from '../../src/application/ServedGame';
import { GameServerError, type ServerLedgerRow, type ServerState } from '../../src/ports';
import { FakeGameServer } from '../fakes/FakeGameServer';
import { FixedClock } from '../fakes/FixedClock';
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

const open = () => new ServedGame({ server, memory, clock: new FixedClock(NOW, '2026-12-02'), account: () => account, now: () => elapsed });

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

		expect(open().last()).toEqual({ state, readAt: NOW, ledger: { version: 20, rows } });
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
