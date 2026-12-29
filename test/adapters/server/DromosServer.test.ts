import { describe, expect, it } from 'vitest';
import { DromosServer } from '../../../src/adapters/server/DromosServer';
import { stateFrom } from '../../../src/adapters/server/gameAnswers';
import { ServerClient } from '../../../src/adapters/server/ServerClient';
import { serverFixture } from '../../fixtures/server';
import { FakeHttp, respond } from '../http/FakeHttp';

const URL = 'https://game.example.org/v1/me';

function serverAnswering(json: unknown): DromosServer {
	const http = new FakeHttp().on(URL, respond(200, json));
	return new DromosServer(new ServerClient(http.send, () => ({ address: 'https://game.example.org', userId: 'u', key: 'k' })), () => 'new-key');
}

describe('DromosServer.whoAmI (H3 S2)', () => {
	it('answers with the name of the key and what it can do', async () => {
		const server = serverAnswering({ userId: 'u', key: { name: 'phone', permissions: ['read', 'play', 'edit'] } });

		expect(await server.whoAmI()).toEqual({ name: 'phone', permissions: ['read', 'play', 'edit'] });
	});

	it('leaves out a permission this version does not know', async () => {
		expect(await serverAnswering({ key: { name: 'phone', permissions: ['read', 'fly'] } }).whoAmI()).toEqual({ name: 'phone', permissions: ['read'] });
	});

	it.each([null, 'text', [], {}, { key: null }, { key: { name: 7, permissions: [] } }, { key: { name: 'phone' } }, { key: { name: 'phone', permissions: 'read' } }])('does not take %j', async (json) => {
		await expect(serverAnswering(json).whoAmI()).rejects.toMatchObject({ kind: 'unexpected' });
	});
});

describe('DromosServer: the game (H3 S4, S6)', () => {
	const serverWith = (path: string, json: unknown) => {
		const http = new FakeHttp().on(`https://game.example.org/v1${path}`, respond(200, json));
		return { http, server: new DromosServer(new ServerClient(http.send, () => ({ address: 'https://game.example.org', userId: 'u', key: 'k' })), () => 'new-key') };
	};

	it('asks for the whole state in one request', async () => {
		const { http, server } = serverWith('/state', await serverFixture('state'));

		expect(await server.state()).toEqual(await serverFixture('state'));
		expect(http.sent()).toEqual(['GET https://game.example.org/v1/state']);
	});

	it('asks for the rows between two days', async () => {
		const { server } = serverWith('/ledger?from=2026-01-01&to=2026-12-02', await serverFixture('ledger'));

		expect(await server.ledger('2026-01-01', '2026-12-02')).toEqual(((await serverFixture('ledger')) as { rows: unknown }).rows);
	});

	it('says unexpected when it is not the answer it knows', async () => {
		await expect(serverWith('/state', { version: 1 }).server.state()).rejects.toMatchObject({ kind: 'unexpected' });
		await expect(serverWith('/ledger?from=a&to=b', []).server.ledger('a', 'b')).rejects.toMatchObject({ kind: 'unexpected' });
	});

	it('asks for the gold between two days', async () => {
		const { server } = serverWith('/purse?from=2026-01-01&to=2026-12-02', await serverFixture('purse'));
		const { offersBought, entries } = (await serverFixture('purse')) as Record<string, unknown>;

		expect(await server.purse('2026-01-01', '2026-12-02')).toEqual({ offersBought, entries });
	});

	it('asks for some tasks by their ids', async () => {
		const { server } = serverWith('/tasks?ids=one,two', await serverFixture('tasks'));

		expect(await server.tasks(['one', 'two'])).toEqual(((await serverFixture('tasks')) as { tasks: unknown }).tasks);
	});
});

describe('DromosServer: what the plugin tells (H3 S7)', () => {
	const telling = async (tell: (server: DromosServer) => Promise<void>) => {
		const http = new FakeHttp();
		for (const path of ['/skills/escriba', '/rules', '/title']) http.on(`https://game.example.org/v1${path}`, respond(200, {}));
		await tell(new DromosServer(new ServerClient(http.send, () => ({ address: 'https://game.example.org', userId: 'u', key: 'k' })), () => 'new-key'));
		const [request] = http.requests;
		expect(request?.headers).toMatchObject({ 'idempotency-key': 'new-key' });
		return { sent: http.sent()[0], body: JSON.parse(request?.body ?? '') as unknown };
	};

	it('the stat and the day of a skill', async () => {
		expect(await telling((server) => server.putSkill({ id: 'escriba', stat: 'sabiduria', unlockedOn: '2026-12-02' }))).toEqual({
			sent: 'PUT https://game.example.org/v1/skills/escriba',
			body: { stat: 'sabiduria', unlockedOn: '2026-12-02' },
		});
	});

	it('the title', async () => {
		expect(await telling((server) => server.putTitle('The Patient'))).toEqual({ sent: 'PUT https://game.example.org/v1/title', body: { title: 'The Patient' } });
	});

	it('the rules, named as in the note', async () => {
		const { rules } = stateFrom(await serverFixture('state'));

		expect(await telling((server) => server.putRules(rules))).toEqual({
			sent: 'PUT https://game.example.org/v1/rules',
			body: {
				xp: { todo: { trivial: 5, easy: 10, medium: 15, hard: 25 }, daily: { trivial: 3, easy: 5, medium: 8, hard: 12 }, streak_bonus: { every: 7, xp: 10 } },
				level_curve: { base: 100, exponent: 1.5 },
				skill_curve: { base: 100, exponent: 1.3 },
				rank_levels: [1, 5, 10, 15, 20],
				gold_per_level: 10,
				gold: { todo: { trivial: 1, easy: 2, medium: 3, hard: 5 }, daily: { trivial: 1, easy: 1, medium: 2, hard: 3 }, streak_bonus: 5, habit: { up: 1, down: 5 } },
			},
		});
	});
});
