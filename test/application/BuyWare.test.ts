import { describe, expect, it, vi } from 'vitest';
import { BuyWare, type Ware } from '../../src/application';
import { GameServerError } from '../../src/ports';
import { aReward } from '../fakes/rewards';
import { aServedGame, aServerState, TODAY } from '../fakes/serverGame';

const COFFEE = aReward('r-coffee', 'Coffee out', 20);
const REWARD: Ware = { kind: 'reward', reward: COFFEE };
const WALK: Ware = { kind: 'offer', offer: { id: 'walk', offer: 'A long walk', price: 30, why: null, until: null } };

function setup(gold = 50) {
	const { server, game, clock } = aServedGame(aServerState({ gold, rewards: [{ ...COFFEE, notes: '' }] }));
	return { server, game, buy: new BuyWare({ server, game, clock }) };
}

describe('BuyWare: buying in the Shop (H3 S11)', () => {
	it('buys a reward by its id, and answers with the gold left and its row in the purse', async () => {
		const { server, buy } = setup();

		expect(await buy.execute(REWARD, 50)).toEqual({
			kind: 'bought',
			item: { name: 'Coffee out', price: 20 },
			gold: 30,
			entry: { date: TODAY, kind: 'purchase', what: 'Coffee out', gold: -20, level: null, offer: null },
		});
		expect(server.told).toEqual([{ what: 'purchase', value: { rewardId: 'r-coffee' } }]);
	});

	it('buys an offer with its price and its id, once', async () => {
		const { server, buy } = setup(100);

		expect(await buy.execute(WALK, 100)).toMatchObject({ kind: 'bought', gold: 70, entry: { what: 'A long walk', gold: -30, offer: 'walk' } });
		expect(await buy.execute(WALK, 70)).toEqual({ kind: 'already-bought', item: { name: 'A long walk', price: 30 } });
		expect(server.told).toEqual([{ what: 'purchase', value: { what: 'A long walk', price: 30, offer: 'walk' } }]);
	});

	it('buys what costs exactly the gold there is, and asks nothing for what is dearer than the gold shown', async () => {
		const { server, buy } = setup(20);

		expect(await buy.execute(WALK, 20)).toEqual({ kind: 'too-dear', item: { name: 'A long walk', price: 30 }, gold: 20 });
		expect(server.asked).toEqual([]);
		expect(await buy.execute(REWARD, 20)).toMatchObject({ kind: 'bought', gold: 0 });
	});

	it('says the gold there is when it was spent elsewhere', async () => {
		const { buy } = setup(5);

		expect(await buy.execute(REWARD, 50)).toEqual({ kind: 'too-dear', item: { name: 'Coffee out', price: 20 }, gold: 5 });
	});

	it('says a reward that was deleted elsewhere is gone', async () => {
		const { server, buy } = setup();
		server.game = { ...server.game, rewards: [] };

		expect(await buy.execute(REWARD, 50)).toEqual({ kind: 'gone', item: { name: 'Coffee out', price: 20 } });
	});

	it.each([
		[new GameServerError('offline'), { kind: 'offline' }],
		[new GameServerError('forbidden'), { kind: 'unauthorized' }],
		[new GameServerError('rate-limited', { retryAfterSeconds: 9 }), { kind: 'rate-limited', retryAfterSeconds: 9 }],
		[new GameServerError('unavailable'), { kind: 'error' }],
		[new GameServerError('conflict', { reason: 'something new' }), { kind: 'error' }],
		[new Error('boom'), { kind: 'error' }],
	])('says why it failed, and never rejects (%s)', async (failure, status) => {
		const { server, buy } = setup();
		server.failure = failure;

		expect(await buy.execute(REWARD, 50)).toEqual({ kind: 'failed', item: { name: 'Coffee out', price: 20 }, status });
	});

	it('fails when the gold that did not pay cannot be read', async () => {
		const { server, buy } = setup(5);
		vi.spyOn(server, 'state').mockRejectedValue(new GameServerError('offline'));

		expect(await buy.execute(REWARD, 50)).toMatchObject({ kind: 'failed', status: { kind: 'offline' } });
	});

	it('forgets the game it knew, whatever came of it: the next question goes to the server', async () => {
		const { server, game, buy } = setup();
		const changed = vi.spyOn(game, 'changed');

		await buy.execute(REWARD, 50);
		server.failure = new GameServerError('offline');
		await buy.execute(REWARD, 30);

		expect(changed).toHaveBeenCalledTimes(2);
	});

	it('runs one purchase at a time, and another once it ends', async () => {
		const { server, buy } = setup();

		const first = buy.execute(REWARD, 50);
		expect(await buy.execute(WALK, 50)).toEqual({ kind: 'busy' });
		await first;

		expect(await buy.execute(WALK, 30)).toMatchObject({ kind: 'bought', gold: 0 });
		expect(server.told).toHaveLength(2);
	});
});
