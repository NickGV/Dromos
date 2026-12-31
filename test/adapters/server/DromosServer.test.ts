import { describe, expect, it } from 'vitest';
import type { HttpFunction, HttpResponse } from '../../../src/adapters/http/http';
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

/** A server that gives these answers to what is written, one after another. */
function serverTaking(...answers: (HttpResponse | Error)[]) {
	const sent: { readonly url: string; readonly key: string | undefined; readonly body: unknown }[] = [];
	const methods: string[] = [];
	const http: HttpFunction = ({ url, method, headers, body }) => {
		methods.push(method ?? 'GET');
		sent.push({ url, key: headers?.['idempotency-key'], body: body === undefined ? undefined : (JSON.parse(body) as unknown) });
		const answer = answers[sent.length - 1] ?? new Error('not scripted');
		return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer);
	};
	let keys = 0;
	const server = new DromosServer(new ServerClient(http, () => ({ address: 'https://game.example.org', userId: 'u', key: 'the-secret' })), () => `key-${(keys += 1)}`);
	return { server, sent, methods };
}

describe('DromosServer.buy (H3 S11)', () => {
	const PURCHASES = 'https://game.example.org/v1/purchases';
	const OFFER = { what: 'A long walk', price: 30, offer: 'walk' };
	const SOLD = respond(200, { gold: -30, balance: 12 });

	it('sends the purchase and answers with the gold it moved and the gold left', async () => {
		const { server, sent } = serverTaking(SOLD, SOLD);

		expect(await server.buy(OFFER)).toEqual({ gold: -30, balance: 12 });
		await server.buy({ rewardId: 'r-coffee' });

		expect(sent).toEqual([
			{ url: PURCHASES, key: 'key-1', body: OFFER },
			{ url: PURCHASES, key: 'key-2', body: { rewardId: 'r-coffee' } },
		]);
	});

	it.each([new Error('net::ERR_CONNECTION_RESET'), respond(503, {})])('sends it once more with the same key when nobody said whether it arrived', async (lost) => {
		const { server, sent } = serverTaking(lost, SOLD);

		expect(await server.buy(OFFER)).toEqual({ gold: -30, balance: 12 });
		expect(sent.map(({ key }) => key)).toEqual(['key-1', 'key-1']);
	});

	it.each([respond(429, {}), respond(401, {})])('still says that nobody answered when the second try is turned away: the first may have been done', async (turnedAway) => {
		const { server } = serverTaking(new Error('net::ERR_CONNECTION_RESET'), turnedAway);

		await expect(server.buy(OFFER)).rejects.toMatchObject({ kind: 'offline' });
	});

	it('says why when the second try is refused by the game', async () => {
		const { server } = serverTaking(respond(503, {}), respond(409, { error: { type: 'conflict', message: 'No', reason: 'not_enough_gold' } }));

		await expect(server.buy(OFFER)).rejects.toMatchObject({ kind: 'conflict', reason: 'not_enough_gold' });
	});

	it('gives up after that', async () => {
		const { server, sent } = serverTaking(new Error('down'), new Error('down'), SOLD);

		await expect(server.buy(OFFER)).rejects.toMatchObject({ kind: 'offline' });
		expect(sent).toHaveLength(2);
	});

	it.each([
		[respond(409, { error: { type: 'conflict', message: 'No', reason: 'not_enough_gold' } }), { kind: 'conflict', reason: 'not_enough_gold' }],
		[respond(404, { error: { type: 'not_found', message: 'No' } }), { kind: 'not-found' }],
		[respond(200, { gold: 'many' }), { kind: 'unexpected' }],
	])('does not send again what the server refused or answered oddly', async (answer, failure) => {
		const { server, sent } = serverTaking(answer, SOLD);

		await expect(server.buy(OFFER)).rejects.toMatchObject(failure);
		expect(sent).toHaveLength(1);
	});
});

describe('DromosServer.createTask (H3 S10)', () => {
	const TASK = { id: '00000000-0000-4000-8000-000000000001', title: 'Stretch', notes: 'link', tags: ['skill/atleta'] };

	it.each([
		[{ ...TASK, kind: 'todo', checklist: [{ title: 'One' }, { title: 'Two' }] } as const, { ...TASK, kind: 'todo', checklist: [{ title: 'One' }, { title: 'Two' }] }],
		[{ ...TASK, kind: 'daily', checklist: [], weekdays: [1, 0] } as const, { ...TASK, kind: 'daily', checklist: [], weekdays: [1, 0] }],
	])('sends the task as the contract names it, and once more with the same key when its answer is lost', async (task, body) => {
		const { server, sent } = serverTaking(new Error('net::ERR_CONNECTION_RESET'), respond(200, { id: TASK.id }));

		await server.createTask(task);

		const request = { url: 'https://game.example.org/v1/tasks', key: 'key-1', body };
		expect(sent).toEqual([request, request]);
	});
});

describe('DromosServer.send (H3 S12, S13)', () => {
	const ID = '00000000-0000-4000-8000-000000000001';
	const ITEM = '00000000-0000-4000-8000-000000000002';
	const PLAYED = { xp: 10, gold: 2, balance: 40, level: 3, levelsReached: [], streak: 4 };

	it.each([
		[{ kind: 'complete', taskId: ID, day: '2026-12-02' } as const, `/tasks/${ID}/complete`, { day: '2026-12-02' }, PLAYED, { xp: 10, gold: 2, streak: 4 }],
		[{ kind: 'undo', taskId: ID, day: '2026-12-01' } as const, `/tasks/${ID}/undo`, { day: '2026-12-01' }, { ...PLAYED, xp: -10, gold: -2, streak: 3 }, { xp: -10, gold: -2, streak: 3 }],
		[{ kind: 'tick', taskId: ID, itemId: ITEM } as const, `/tasks/${ID}/checklist/${ITEM}/tick`, undefined, { id: ID }, { xp: 0, gold: 0, streak: 0 }],
		[{ kind: 'untick', taskId: ID, itemId: ITEM } as const, `/tasks/${ID}/checklist/${ITEM}/untick`, undefined, { id: ID }, { xp: 0, gold: 0, streak: 0 }],
	])('sends %o with the key it is given, and says what it moved and the version it left', async (play, path, body, answer, moved) => {
		const { server, sent } = serverTaking(new Error('net::ERR_CONNECTION_RESET'), respond(200, answer, { 'X-State-Version': '21' }));

		expect(await server.send(play, 'the-key')).toEqual({ version: 21, ...moved });

		const request = { url: `https://game.example.org/v1${path}`, key: 'the-key', body };
		expect(sent).toEqual([request, request]);
	});

	it.each([
		[PLAYED, {}],
		[PLAYED, { 'x-state-version': 'soon' }],
		[{ id: ID }, { 'x-state-version': '21' }],
	])('does not take %o with the headers %o for an answer', async (answer, headers) => {
		const { server } = serverTaking(respond(200, answer, headers));

		await expect(server.send({ kind: 'complete', taskId: ID, day: '2026-12-02' }, 'k')).rejects.toMatchObject({ kind: 'unexpected' });
	});
});

describe('DromosServer: habits (H3 S12)', () => {
	const ID = '00000000-0000-4000-8000-000000000001';

	it('scores one for or against, about a day', async () => {
		const { server, sent } = serverTaking(respond(200, { gold: -5, balance: 7 }, { 'x-state-version': '9' }));

		expect(await server.send({ kind: 'down', taskId: ID, day: '2026-11-10' }, 'key')).toEqual({ version: 9, xp: 0, gold: -5, streak: 0 });
		expect(sent).toEqual([{ url: `https://game.example.org/v1/tasks/${ID}/score`, key: 'key', body: { direction: 'down', day: '2026-11-10' } }]);
	});

	it('creates one, which has no checklist', async () => {
		const { server, sent } = serverTaking(respond(200, { id: ID }, { 'x-state-version': '9' }));

		expect(await server.send({ kind: 'create', task: { id: ID, kind: 'habit', title: 'Water', notes: '', tags: [], up: true, down: false } }, 'key')).toEqual({ version: 9, xp: 0, gold: 0, streak: 0 });

		expect(sent[0]?.body).toEqual({ id: ID, kind: 'habit', title: 'Water', notes: '', tags: [], up: true, down: false });
	});
});

describe('DromosServer: change and delete a task (H3 S12)', () => {
	const ID = '00000000-0000-4000-8000-000000000001';

	it('sends only the fields to change, and once more with the same key when the answer is lost', async () => {
		const { server, sent } = serverTaking(new Error('net::ERR_CONNECTION_RESET'), respond(200, { id: ID }, { 'x-state-version': '9' }));

		await server.send({ kind: 'edit', taskId: ID, changes: { dueOn: null, checklist: [{ id: 'a', title: 'One' }, { title: 'New' }] } }, 'key-1');

		const request = { url: `https://game.example.org/v1/tasks/${ID}`, key: 'key-1', body: { dueOn: null, checklist: [{ id: 'a', title: 'One' }, { title: 'New' }] } };
		expect(sent).toEqual([request, request]);
	});

	it('deletes it', async () => {
		const { server, sent } = serverTaking(respond(200, { id: ID }, { 'x-state-version': '9' }));

		await server.send({ kind: 'delete', taskId: ID }, 'key-1');

		expect(sent).toEqual([{ url: `https://game.example.org/v1/tasks/${ID}`, key: 'key-1', body: undefined }]);
	});
});

describe('DromosServer: a 200 that is not an answer of the server (H3 S3)', () => {
	it.each([
		['a task', (server: DromosServer) => server.createTask({ id: '00000000-0000-4000-8000-000000000001', kind: 'todo', title: 'Stretch', notes: '', tags: [], checklist: [] })],
		['a change', (server: DromosServer) => server.send({ kind: 'edit', taskId: '00000000-0000-4000-8000-000000000001', changes: { title: 'Run' } }, 'k')],
		['a deletion', (server: DromosServer) => server.send({ kind: 'delete', taskId: '00000000-0000-4000-8000-000000000001' }, 'k')],
		['a skill', (server: DromosServer) => server.putSkill({ id: 'escriba', stat: 'sabiduria', unlockedOn: null })],
		['a title', (server: DromosServer) => server.putTitle('The Patient')],
	])('is not taken for %s that was written', async (_what, write) => {
		const { server, sent } = serverTaking(respond(200, null));

		await expect(write(server)).rejects.toMatchObject({ kind: 'unexpected' });
		expect(sent).toHaveLength(1);
	});
});

describe('DromosServer: the rewards (H3 S17)', () => {
	const REWARDS = 'https://game.example.org/v1/rewards';
	const FILM = { id: '00000000-0000-4000-8000-000000000001', name: 'A film', notes: '', price: 4 };
	const DONE = respond(200, { id: FILM.id });

	it('creates one, and deletes it by its id', async () => {
		const { server, sent, methods } = serverTaking(DONE, DONE);

		await server.createReward(FILM);
		await server.deleteReward(FILM.id);

		expect(methods).toEqual(['POST', 'DELETE']);
		expect(sent).toEqual([
			{ url: REWARDS, key: 'key-1', body: FILM },
			{ url: `${REWARDS}/${FILM.id}`, key: 'key-2', body: undefined },
		]);
	});

	it('sends it once more with the same key when nobody said whether it arrived', async () => {
		const { server, sent } = serverTaking(new Error('net::ERR_CONNECTION_RESET'), DONE);

		await server.createReward(FILM);

		expect(sent.map(({ key }) => key)).toEqual(['key-1', 'key-1']);
	});

	it('says why it was refused', async () => {
		await expect(serverTaking(respond(409, { error: { type: 'conflict', message: 'No', reason: 'id_taken' } })).server.createReward(FILM)).rejects.toMatchObject({ kind: 'conflict', reason: 'id_taken' });
		await expect(serverTaking(respond(404, { error: { type: 'not_found', message: 'No' } })).server.deleteReward(FILM.id)).rejects.toMatchObject({ kind: 'not-found' });
	});
});
