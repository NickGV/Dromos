import { describe, expect, it, vi } from 'vitest';
import { EditRewards, rewardProblem, type RewardDraft } from '../../src/application';
import { GameServerError } from '../../src/ports';
import { aReward } from '../fakes/rewards';
import { aServedGame, aServerState } from '../fakes/serverGame';

const COFFEE = aReward('r-coffee', 'Coffee out', 20);
const FILM: RewardDraft = { name: ' A film ', price: '4', notes: '' };

function setup() {
	const { server, game } = aServedGame(aServerState({ rewards: [{ ...COFFEE, notes: '' }] }));
	return { server, game, rewards: new EditRewards({ server, game }) };
}

describe('rewardProblem: what keeps a reward from being added (H3 S17)', () => {
	it.each([
		[FILM, null],
		[{ ...FILM, price: ' 12 ' }, null],
		[{ ...FILM, name: '  ' }, 'no-name'],
		[{ ...FILM, price: '' }, 'no-price'],
		[{ ...FILM, price: '0' }, 'no-price'],
		[{ ...FILM, price: '-3' }, 'no-price'],
		[{ ...FILM, price: '2.5' }, 'no-price'],
		[{ ...FILM, price: '1e2' }, 'no-price'],
		[{ ...FILM, price: '99999999999999999999' }, 'no-price'],
		[{ name: '', price: '', notes: '' }, 'no-name'],
	] as const)('%j → %s', (draft, problem) => {
		expect(rewardProblem(draft)).toBe(problem);
	});
});

describe('EditRewards: adding a reward (H3 S17)', () => {
	it('gives the server the reward with the id it was told, and answers with it', async () => {
		const { server, rewards } = setup();

		expect(await rewards.add('r-film', FILM)).toEqual({ kind: 'added', reward: { id: 'r-film', name: 'A film', price: 4, notes: null } });
		expect(server.told).toEqual([{ what: 'reward', value: { id: 'r-film', name: 'A film', price: 4, notes: '' } }]);
	});

	it('keeps its notes', async () => {
		const { rewards } = setup();

		expect(await rewards.add('r-film', { ...FILM, notes: 'On a Friday' })).toMatchObject({ reward: { notes: 'On a Friday' } });
	});

	it('adds it once when the answer was lost and it is tried again, and says what the server kept', async () => {
		const { server, rewards } = setup();
		server.losesAnswers = true;
		expect(await rewards.add('r-film', FILM)).toEqual({ kind: 'failed', status: { kind: 'offline' } });
		server.losesAnswers = false;

		expect(await rewards.add('r-film', { ...FILM, price: '6' })).toEqual({ kind: 'added', reward: { id: 'r-film', name: 'A film', price: 4, notes: null } });
		expect(server.told).toHaveLength(1);
	});
});

describe('EditRewards: deleting a reward (H3 S17)', () => {
	it('deletes it by its id', async () => {
		const { server, rewards } = setup();

		expect(await rewards.remove(COFFEE)).toEqual({ kind: 'deleted', reward: COFFEE });
		expect(server.told).toEqual([{ what: 'reward-deleted', value: 'r-coffee' }]);
		expect(server.game.rewards).toEqual([]);
	});

	it('counts one that is not there any more as deleted', async () => {
		const { server, rewards } = setup();
		server.game = { ...server.game, rewards: [] };

		expect(await rewards.remove(COFFEE)).toEqual({ kind: 'deleted', reward: COFFEE });
	});
});

describe('EditRewards: when it cannot', () => {
	it.each([
		[new GameServerError('offline'), { kind: 'offline' }],
		[new GameServerError('forbidden'), { kind: 'unauthorized' }],
		[new GameServerError('rate-limited', { retryAfterSeconds: 9 }), { kind: 'rate-limited', retryAfterSeconds: 9 }],
		[new GameServerError('conflict', { reason: 'something new' }), { kind: 'error' }],
		[new Error('boom'), { kind: 'error' }],
	])('says why, and never rejects (%s)', async (failure, status) => {
		const { server, rewards } = setup();
		server.failure = failure;

		expect(await rewards.add('r-film', FILM)).toEqual({ kind: 'failed', status });
		expect(await rewards.remove(COFFEE)).toEqual({ kind: 'failed', status });
	});

	it('forgets the game it knew, whatever came of it', async () => {
		const { server, game, rewards } = setup();
		const changed = vi.spyOn(game, 'changed');

		await rewards.add('r-film', FILM);
		await rewards.remove(COFFEE);
		server.failure = new GameServerError('offline');
		await rewards.remove(COFFEE);

		expect(changed).toHaveBeenCalledTimes(3);
	});
});
