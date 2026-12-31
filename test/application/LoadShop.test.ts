import { describe, expect, it, vi } from 'vitest';
import { LoadShop, type ShopSnapshot } from '../../src/application';
import type { Offer } from '../../src/domain';
import { GameServerError, type ServerPurseEntry } from '../../src/ports';
import { InMemoryOfferRepository } from '../fakes/InMemoryOfferRepository';
import { aServedGame, aServerState, TODAY } from '../fakes/serverGame';

const COFFEE = { id: 'r-coffee', name: 'Coffee out', notes: 'At the corner café', price: 20 };
const BOOK = { id: 'r-book', name: 'A new book', notes: '', price: 75 };
const REWARDS = [COFFEE, { ...BOOK, notes: null }];

const anOffer = (id: string, until: string | null = null): Offer => ({ id, offer: `Offer ${id}`, price: 30, why: null, until });
const entry = (day: string, what: string, overrides: Partial<ServerPurseEntry> = {}): ServerPurseEntry => ({ day, kind: 'purchase', what, gold: -5, level: null, offer: null, taskId: null, taskDay: null, ...overrides });

function setup({ offers = [], entries = [], offersBought = [] }: { offers?: Offer[]; entries?: ServerPurseEntry[]; offersBought?: string[] } = {}) {
	const served = aServedGame(aServerState({ gold: 124, rewards: [COFFEE, BOOK] }));
	served.server.gold = { offersBought, entries };
	const settings = Object.assign(served.settings, { configured: true });
	const note = new InMemoryOfferRepository(offers);
	/** Obsidian opened again on this device. */
	const reopen = () => new LoadShop({ game: served.reopen().game, offers: note, clock: served.clock, isConfigured: () => settings.configured });
	return { ...served, settings, note, load: reopen(), reopen };
}

describe('LoadShop: the gold, the rewards and the purchases (H3 S11)', () => {
	it('reads them from the server, and can sell', async () => {
		const { load, server } = setup();

		expect(await load.execute()).toEqual({ status: { kind: 'ready' }, gold: 124, rewards: REWARDS, offers: [], offersUnreadable: [], purchases: [], movements: [] });
		expect(server.told).toEqual([]);
	});

	it('lists the last five purchases, newest first, and nothing else of the purse', async () => {
		const entries = [entry('2026-11-01', 'Tea'), entry('2026-11-02', 'Film', { gold: -15, offer: 'film' }), entry('2026-11-02', 'Level 3', { kind: 'bonus', gold: 30, level: 3 }), entry('2026-11-03', 'Run', { kind: 'task', gold: 2 }), ...['a', 'b', 'c', 'd'].map((what) => entry('2026-11-04', what))];

		const { purchases } = await setup({ entries }).load.execute();

		expect(purchases?.map(({ what }) => what)).toEqual(['d', 'c', 'b', 'a', 'Film']);
		expect(purchases?.[4]).toEqual({ date: '2026-11-02', kind: 'purchase', what: 'Film', gold: -15, level: null, offer: 'film' });
	});

	it('lists the last twenty movements of any kind, newest first (S18)', async () => {
		const entries = [
			entry('2026-11-01', 'Tea'),
			...Array.from({ length: 16 }, (_, index) => entry('2026-11-02', `Run ${index}`, { kind: 'task', gold: 2, taskId: 't-run' })),
			entry('2026-11-03', 'Read', { kind: 'streak', gold: 5, taskId: 't-read', taskDay: '2026-11-03' }),
			entry('2026-11-03', 'Level 3', { kind: 'bonus', gold: 30, level: 3 }),
			entry('2026-11-03', 'Screen time', { kind: 'habit', gold: -5, taskId: 't-screen', taskDay: '2026-11-02' }),
			entry('2026-11-04', 'Film', { gold: -15, offer: 'film' }),
			entry('2026-10-31', 'Habitica', { kind: 'opening', gold: 90 }),
		];

		const { movements } = await setup({ entries }).load.execute();

		expect(movements).toHaveLength(20);
		expect(movements?.slice(0, 5)).toEqual([
			{ date: '2026-11-04', kind: 'purchase', what: 'Film', gold: -15, level: null },
			{ date: '2026-11-03', kind: 'habit', what: 'Screen time', gold: -5, level: null },
			{ date: '2026-11-03', kind: 'bonus', what: 'Level 3', gold: 30, level: 3 },
			{ date: '2026-11-03', kind: 'streak', what: 'Read', gold: 5, level: null },
			{ date: '2026-11-02', kind: 'task', what: 'Run 15', gold: 2, level: null },
		]);
		expect(movements?.map(({ what }) => what)).not.toContain('Tea');
	});

	it('gives what this device remembers before the server answers, and sells nothing with it', async () => {
		const { load, reopen, server } = setup({ offers: [anOffer('walk'), anOffer('film')], entries: [entry('2026-11-02', 'Film')], offersBought: ['film'] });
		await load.execute();
		server.game = { ...server.game, version: 2, gold: 90 };
		const shown: ShopSnapshot[] = [];

		const shop = await reopen().execute((remembered) => shown.push(remembered));

		expect(shown).toEqual([{ status: { kind: 'reading' }, gold: 124, rewards: REWARDS, offers: [anOffer('walk')], offersUnreadable: [], purchases: [expect.objectContaining({ what: 'Film' })], movements: [expect.objectContaining({ what: 'Film' })] }]);
		expect(shop).toMatchObject({ status: { kind: 'ready' }, gold: 90 });
	});

	it.each([
		[new GameServerError('offline'), { kind: 'offline' }],
		[new GameServerError('unauthorized'), { kind: 'unauthorized' }],
		[new GameServerError('rate-limited', { retryAfterSeconds: 12 }), { kind: 'rate-limited', retryAfterSeconds: 12 }],
		[new GameServerError('unavailable'), { kind: 'error' }],
	] as const)('keeps what it remembers when the server does not answer, and says why (%s)', async (failure, status) => {
		const { load, server } = setup({ offers: [anOffer('walk')] });
		const good = await load.execute();
		server.failure = failure;

		expect(await load.execute()).toEqual({ ...good, status });
	});

	it('has only the offers on a device that has never known the rest', async () => {
		const { load, server } = setup({ offers: [anOffer('walk')] });
		server.failure = new GameServerError('offline');

		expect(await load.execute()).toEqual({ status: { kind: 'offline' }, gold: null, rewards: null, offers: [anOffer('walk')], offersUnreadable: [], purchases: null, movements: null });
	});

	it('cannot sell when only the purse fails: an offer may be bought already', async () => {
		const { load, server } = setup();
		vi.spyOn(server, 'purse').mockRejectedValue(new GameServerError('offline'));

		expect(await load.execute()).toMatchObject({ status: { kind: 'offline' }, gold: 124, rewards: REWARDS });
	});

	it('asks nothing without a server in the settings, and says so', async () => {
		const { load, settings, server } = setup({ offers: [anOffer('walk')] });
		settings.configured = false;

		expect(await load.execute()).toMatchObject({ status: { kind: 'not-configured' }, gold: null, offers: [{ id: 'walk' }] });
		expect(server.asked).toEqual([]);
	});
});

describe("LoadShop: Esdras's offers (M10 S2)", () => {
	it('are the ones not bought and not past their last day', async () => {
		const offers = [anOffer('past', '2026-11-09'), anOffer('today', TODAY), anOffer('bought'), anOffer('always')];

		expect((await setup({ offers, offersBought: ['bought'] }).load.execute()).offers.map(({ id }) => id)).toEqual(['today', 'always']);
	});

	it('passes on the rows of Shop.md it could not read, and shows no offers when it cannot read the note', async () => {
		const { load, note } = setup({ offers: [anOffer('walk')] });
		const unreadable = [{ path: 'Dromos/Shop.md', line: 7, text: '| x |' }];
		vi.spyOn(note, 'load').mockResolvedValueOnce({ offers: [], unreadable }).mockRejectedValueOnce(new Error('disk'));

		expect((await load.execute()).offersUnreadable).toEqual(unreadable);
		expect(await load.execute()).toMatchObject({ status: { kind: 'ready' }, gold: 124, offers: [], offersUnreadable: [] });
	});
});
