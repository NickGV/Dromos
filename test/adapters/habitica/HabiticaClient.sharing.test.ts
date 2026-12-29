import { describe, expect, it } from 'vitest';
import { HabiticaClient } from '../../../src/adapters/habitica/HabiticaClient';
import type { HttpFunction, HttpResponse } from '../../../src/adapters/http/http';
import { TaskSourceError } from '../../../src/ports/TaskSourceError';
import { FakeHttp, respond } from '../http/FakeHttp';

const BASE = 'https://habitica.com/api/v3';
const LIST = '/tasks/user?type=todos';
const LIST_URL = `${BASE}${LIST}`;
const ONE = '/tasks/3f2a1c8e-0000-4000-8000-000000000001';
const ONE_URL = `${BASE}${ONE}`;
const ok = (data: unknown): HttpResponse => respond(200, { success: true, data });

function setup(start = 1_000) {
	const clock = { ms: start };
	const http = new FakeHttp();
	const client = new HabiticaClient(http.send, () => ({ userId: 'user', apiToken: 'token' }), { now: () => clock.ms });
	return { clock, http, client };
}

async function failureOf(promise: Promise<unknown>): Promise<TaskSourceError> {
	const error: unknown = await promise.then(
		() => null,
		(reason: unknown) => reason,
	);
	if (!(error instanceof TaskSourceError)) throw new Error(`expected a TaskSourceError, got ${String(error)}`);
	return error;
}

describe('HabiticaClient: shared GETs (perf-improvements S2)', () => {
	it('answers a GET of the same path from the one still in flight', async () => {
		let release: (response: HttpResponse) => void = () => undefined;
		let calls = 0;
		const http: HttpFunction = () => {
			calls += 1;
			return new Promise((resolve) => {
				release = resolve;
			});
		};
		const client = new HabiticaClient(http, () => ({ userId: 'user', apiToken: 'token' }), { now: () => 0 });

		const first = client.get(LIST);
		const second = client.get(LIST);
		await Promise.resolve();
		await Promise.resolve();
		release(ok([{ id: 'a' }]));

		expect(await first).toEqual([{ id: 'a' }]);
		expect(await second).toEqual([{ id: 'a' }]);
		expect(calls).toBe(1);
	});

	it('reuses a 2xx answer for 5 s and asks again after that', async () => {
		const { clock, http, client } = setup();
		http.on(LIST_URL, ok([]));

		await client.get(LIST);
		clock.ms += 4_999;
		await client.get(LIST);
		expect(http.sent()).toHaveLength(1);

		clock.ms += 2;
		await client.get(LIST);
		expect(http.sent()).toHaveLength(2);
	});

	it('keeps paths apart', async () => {
		const { http, client } = setup();
		http.on(LIST_URL, ok([])).on(`${BASE}/tasks/user?type=dailys`, ok([]));

		await client.get(LIST);
		await client.get('/tasks/user?type=dailys');

		expect(http.sent()).toHaveLength(2);
	});

	it('never reuses a failed answer, a non-2xx one, or an offline error', async () => {
		const { http, client } = setup();
		http.on(LIST_URL, respond(500, {}));
		await failureOf(client.get(LIST));
		http.on(LIST_URL, ok(['fine']));
		expect(await client.get(LIST)).toEqual(['fine']);

		const offline = setup();
		offline.http.on(LIST_URL, new Error('network down'));
		expect((await failureOf(offline.client.get(LIST))).kind).toBe('Offline');
		offline.http.on(LIST_URL, ok(['back']));
		expect(await offline.client.get(LIST)).toEqual(['back']);
	});

	it('never reuses a 404 seen through find', async () => {
		const { http, client } = setup();
		http.on(ONE_URL, respond(404, { success: false }));
		expect(await client.find(ONE)).toBeNull();
		http.on(ONE_URL, ok({ id: 'x' }));

		expect(await client.find(ONE)).toEqual({ id: 'x' });
		expect(http.sent()).toHaveLength(2);
	});

	it.each(['post', 'put', 'delete'] as const)('never reuses a %s and empties what is kept', async (method) => {
		const { http, client } = setup();
		http.on(LIST_URL, ok([])).onMethod('POST', ONE_URL, ok({})).onMethod('PUT', ONE_URL, ok({})).onMethod('DELETE', ONE_URL, ok({}));
		await client.get(LIST);

		await (method === 'delete' ? client.delete(ONE) : client[method](ONE, {}));
		await (method === 'delete' ? client.delete(ONE) : client[method](ONE, {}));
		await client.get(LIST);

		expect(http.sent().filter((line) => line.startsWith(method.toUpperCase()))).toHaveLength(2);
		expect(http.sent().filter((line) => line === `GET ${LIST_URL}`)).toHaveLength(2);
	});

	it('does not keep an answer that was in flight when a write emptied the store', async () => {
		const { http, client } = setup();
		http.on(LIST_URL, ok(['old'])).onMethod('POST', ONE_URL, ok({}));
		const pending = client.get(LIST);
		await client.post(ONE);
		await pending;
		http.on(LIST_URL, ok(['new']));

		expect(await client.get(LIST)).toEqual(['new']);
	});

	it('gives each caller its own copy: one caller changing it does not change what another receives', async () => {
		const { http, client } = setup();
		http.on(LIST_URL, ok([{ id: 'a', tags: ['x'] }]));
		const [first, second] = await Promise.all([client.get(LIST), client.get(LIST)]);

		(first as { tags: string[] }[])[0]?.tags.push('mutated');
		(first as unknown[]).pop();
		const third = await client.get(LIST);

		expect(second).toEqual([{ id: 'a', tags: ['x'] }]);
		expect(third).toEqual([{ id: 'a', tags: ['x'] }]);
		expect(http.sent()).toHaveLength(1);
	});

	it('keeps 401 as Unauthorized for every sharing caller', async () => {
		const { http, client } = setup();
		http.on(LIST_URL, respond(401, {}));

		const errors = await Promise.all([failureOf(client.get(LIST)), failureOf(client.get(LIST))]);

		expect(errors.map((error) => error.kind)).toEqual(['Unauthorized', 'Unauthorized']);
	});
});

describe('HabiticaClient: hold after a 429 (perf-improvements S3)', () => {
	it('sends nothing until Retry-After has passed and fails at once with the seconds left', async () => {
		const { clock, http, client } = setup();
		http.on(LIST_URL, respond(429, {}, { 'Retry-After': '30' }));
		expect((await failureOf(client.get(LIST))).retryAfterSeconds).toBe(30);

		clock.ms += 10_500;
		const held = await failureOf(client.get('/tasks/user?type=dailys'));
		const heldWrite = await failureOf(client.post(ONE, {}));

		expect(held).toMatchObject({ kind: 'RateLimited', retryAfterSeconds: 20 });
		expect(heldWrite).toMatchObject({ kind: 'RateLimited', retryAfterSeconds: 20 });
		expect(http.sent()).toHaveLength(1);

		clock.ms += 19_500;
		http.on(LIST_URL, ok(['again']));
		expect(await client.get(LIST)).toEqual(['again']);
		expect(http.sent()).toHaveLength(2);
	});

	it('holds 60 s when Retry-After is absent or unreadable', async () => {
		for (const headers of [{}, { 'Retry-After': 'soon' }] as Record<string, string>[]) {
			const { clock, http, client } = setup();
			http.on(LIST_URL, respond(429, {}, headers));
			await failureOf(client.get(LIST));

			clock.ms += 59_000;
			expect(await failureOf(client.get(LIST))).toMatchObject({ kind: 'RateLimited', retryAfterSeconds: 1 });
			expect(http.sent()).toHaveLength(1);

			clock.ms += 1_000;
			await failureOf(client.get(LIST));
			expect(http.sent()).toHaveLength(2);
		}
	});

	it('reports at least 1 second, and a request just before the end still waits', async () => {
		const { clock, http, client } = setup();
		http.on(LIST_URL, respond(429, {}, { 'Retry-After': '5' }));
		await failureOf(client.get(LIST));

		clock.ms += 4_999;

		expect(await failureOf(client.get(LIST))).toMatchObject({ retryAfterSeconds: 1 });
	});

	it('holds find as well, and a held message carries no credentials or ids', async () => {
		const { http, client } = setup();
		http.on(LIST_URL, respond(429, {}, { 'Retry-After': '30' }));
		await failureOf(client.get(LIST));

		const error = await failureOf(client.find(ONE));

		expect(error.kind).toBe('RateLimited');
		expect(error.message).not.toContain('3f2a1c8e');
		expect(error.message).not.toContain('token');
		expect(http.sent()).toHaveLength(1);
	});
});

describe('HabiticaClient: shared GETs and the account', () => {
	it('does not reuse an answer after the credentials change', async () => {
		const http = new FakeHttp().on(LIST_URL, ok([]));
		let userId = 'first';
		const client = new HabiticaClient(http.send, () => ({ userId, apiToken: 'token' }), { now: () => 0 });

		await client.get(LIST);
		userId = 'second';
		await client.get(LIST);

		expect(http.requests.map((request) => request.headers['x-api-user'])).toEqual(['first', 'second']);
	});
});

// Verifier probes: callers that join one request, and writes interleaved with reads.
interface Deferred {
	readonly method: string;
	readonly resolve: (response: HttpResponse) => void;
	readonly reject: (error: Error) => void;
}

function manual(clock = { ms: 0 }) {
	const pending: Deferred[] = [];
	const http: HttpFunction = (request) =>
		new Promise((resolve, reject) => {
			pending.push({ method: request.method, resolve, reject });
		});
	const client = new HabiticaClient(http, () => ({ userId: 'user', apiToken: 'token' }), { now: () => clock.ms });
	return { pending, client, clock };
}

// Lets the credentials await of each caller finish, so every request that will go out has gone out.
async function flush(): Promise<void> {
	for (let turn = 0; turn < 10; turn++) await Promise.resolve();
}

describe('HabiticaClient: joined callers and write interleavings', () => {
	it.each([
		['500', 'Unknown'],
		['429', 'RateLimited'],
		['offline', 'Offline'],
	] as const)('every caller that joined one request sees its %s, and nothing is kept', async (mode, kind) => {
		const { pending, client } = manual();
		const callers = [client.get(LIST), client.get(LIST), client.find(LIST)];
		await flush();
		expect(pending).toHaveLength(1);

		if (mode === 'offline') pending[0]?.reject(new Error('network down'));
		else pending[0]?.resolve(respond(mode === '500' ? 500 : 429, {}, mode === '429' ? { 'Retry-After': '7' } : {}));
		const errors = await Promise.all(callers.map(failureOf));

		expect(errors.map((error) => error.kind)).toEqual([kind, kind, kind]);
		if (mode === '429') expect(errors.map((error) => error.retryAfterSeconds)).toEqual([7, 7, 7]);
		if (mode === '429') return; // the hold, not the cache, answers the next request
		const next = client.get(LIST);
		await flush();
		expect(pending).toHaveLength(2);
		pending[1]?.resolve(ok([1]));
		expect(await next).toEqual([1]);
	});

	it('does not keep a GET that was in flight when a POST started, whichever answers first', async () => {
		const { pending, client } = manual();
		const read = client.get(LIST);
		await flush();
		const write = client.post(ONE, {});
		await flush();
		pending[0]?.resolve(ok([1]));
		await read;
		pending[1]?.resolve(ok({}));
		await write;

		const next = client.get(LIST);
		await flush();
		expect(pending).toHaveLength(3);
		pending[2]?.resolve(ok([2]));
		expect(await next).toEqual([2]);
	});

	it('does not keep a GET that started during a write and answered after it ended', async () => {
		const { pending, client } = manual();
		const write = client.post(ONE, {});
		await flush();
		const read = client.get(LIST);
		await flush();
		pending[0]?.resolve(ok({}));
		await write;
		pending[1]?.resolve(ok([3]));
		await read;

		const next = client.get(LIST);
		await flush();
		expect(pending).toHaveLength(3);
		pending[2]?.resolve(ok([4]));
		expect(await next).toEqual([4]);
	});

	it.each([
		['post', 500],
		['post', 'offline'],
		['put', 500],
		['put', 'offline'],
	] as const)('a %s that fails (%s) still empties what is kept', async (method, failure) => {
		const { http, client } = setup();
		http.on(LIST_URL, ok(['kept']));
		http.onMethod(method === 'post' ? 'POST' : 'PUT', ONE_URL, failure === 'offline' ? new Error('network down') : respond(500, {}));
		await client.get(LIST);

		await failureOf(client[method](ONE, {}));
		await client.get(LIST);

		expect(http.sent().filter((line) => line === `GET ${LIST_URL}`)).toHaveLength(2);
	});

	it('counts the 5 s from the answer, not from the request', async () => {
		const { pending, client, clock } = manual();
		const read = client.get(LIST);
		await flush();
		clock.ms = 3_000;
		pending[0]?.resolve(ok([1]));
		await read;

		clock.ms = 7_999;
		await client.get(LIST);

		expect(pending).toHaveLength(1);
	});

	it('holds later GETs after a 429 that came from a POST', async () => {
		const { clock, http, client } = setup();
		http.onMethod('POST', ONE_URL, respond(429, {}));
		await failureOf(client.post(ONE, {}));

		expect(await failureOf(client.get(LIST))).toMatchObject({ kind: 'RateLimited', retryAfterSeconds: 60 });
		expect(http.sent()).toHaveLength(1);
		clock.ms += 60_000;
		http.on(LIST_URL, ok([]));
		await client.get(LIST);
		expect(http.sent()).toHaveLength(2);
	});

	it('does not hold after a 429 with Retry-After: 0', async () => {
		const { http, client } = setup();
		http.on(LIST_URL, respond(429, {}, { 'Retry-After': '0' }));

		await failureOf(client.get(LIST));
		await failureOf(client.get(LIST));

		expect(http.sent()).toHaveLength(2);
	});
});
