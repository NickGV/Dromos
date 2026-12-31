import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HttpFunction } from '../../../src/adapters/http/http';
import { withTimeout } from '../../../src/adapters/http/withTimeout';
import { ServerClient, type ServerConnection } from '../../../src/adapters/server/ServerClient';
import { GameServerError } from '../../../src/ports/GameServerError';
import { FakeHttp, respond, type FakeOutcome } from '../http/FakeHttp';

const USER = '11111111-2222-4333-8444-555555555555';
const KEY = 'secret-key-3f9c1d52';
const CONNECTION: ServerConnection = { address: 'https://game.example.org/', userId: USER, key: KEY };
const URL = 'https://game.example.org/v1/me';

const asIs = (json: unknown): unknown => json;

function clientWith(outcome: FakeOutcome, connection: ServerConnection = CONNECTION) {
	const http = new FakeHttp().on(URL, outcome);
	return { http, client: new ServerClient(http.send, () => connection) };
}

async function failureOf(request: Promise<unknown>): Promise<GameServerError> {
	const error: unknown = await request.then(
		() => null,
		(reason: unknown) => reason,
	);
	if (!(error instanceof GameServerError)) throw new Error(`expected a GameServerError, got ${String(error)}`);
	return error;
}

const refusal = (status: number, error: Record<string, unknown>, headers: Record<string, string> = {}) => respond(status, { error: { message: `text of the server ${KEY}`, ...error } }, headers);

describe('ServerClient: requests (H3 S3)', () => {
	it('reads a path of the contract with the two headers and nothing else', async () => {
		const { client, http } = clientWith(respond(200, { ok: 1 }));

		expect(await client.get('/me', asIs)).toEqual({ ok: 1 });

		expect(http.requests).toEqual([{ url: URL, method: 'GET', headers: { 'x-api-user': USER, 'x-api-key': KEY } }]);
	});

	it('writes with its idempotency key and a JSON body', async () => {
		const { client, http } = clientWith(respond(200, null));

		await client.write('PUT', '/me', asIs, { key: 'once-1', body: { a: 1 } });

		expect(http.requests).toEqual([
			{
				url: URL,
				method: 'PUT',
				headers: { 'x-api-user': USER, 'x-api-key': KEY, 'idempotency-key': 'once-1', 'content-type': 'application/json' },
				body: '{"a":1}',
			},
		]);
	});

	it('writes without a body when there is none', async () => {
		const { client, http } = clientWith(respond(204, null));

		await client.write('DELETE', '/me', asIs, { key: 'once-2' });

		expect(http.requests).toEqual([{ url: URL, method: 'DELETE', headers: { 'x-api-user': USER, 'x-api-key': KEY, 'idempotency-key': 'once-2' } }]);
	});

	it('reads the settings on every request, so a change applies', async () => {
		const http = new FakeHttp().on(URL, respond(200, null));
		let key = 'first';
		const client = new ServerClient(http.send, () => ({ ...CONNECTION, key }));

		await client.get('/me', asIs);
		key = '  second ';
		await client.get('/me', asIs);

		expect(http.requests.map((request) => request.headers['x-api-key'])).toEqual(['first', 'second']);
	});
});

describe('ServerClient: failures (H3 S3)', () => {
	it.each([
		[refusal(401, { type: 'unauthorized' }), 'unauthorized'],
		[refusal(403, { type: 'forbidden' }), 'forbidden'],
		[refusal(404, { type: 'not_found' }), 'not-found'],
		[refusal(409, { type: 'conflict', reason: 'day_closed' }), 'conflict'],
		[refusal(400, { type: 'validation', fields: ['title'] }), 'not-valid'],
		[refusal(503, { type: 'unavailable' }), 'unavailable'],
		[refusal(500, { type: 'internal' }), 'unavailable'],
		// Answers that are not of the contract: a gateway, another site at that address, a login page.
		[respond(502, null), 'unavailable'],
		[respond(401, null), 'unauthorized'],
		[respond(429, null), 'rate-limited'],
		[respond(404, null), 'unexpected'],
		[respond(403, null), 'unexpected'],
		[respond(302, null), 'unexpected'],
		[refusal(418, { type: 'teapot' }), 'unexpected'],
		[refusal(404, { type: 'toString' }), 'unexpected'],
		[refusal(404, { type: '__proto__' }), 'unexpected'],
		[new Error('net::ERR_INTERNET_DISCONNECTED'), 'offline'],
	] as const)('%o is %s', async (outcome, kind) => {
		expect((await failureOf(clientWith(outcome).client.get('/me', asIs))).kind).toBe(kind);
	});

	it('tells the wait of a rate limit, and none when the server does not say it', async () => {
		const wait = async (headers: Record<string, string>) => (await failureOf(clientWith(refusal(429, { type: 'rate_limited' }, headers)).client.get('/me', asIs))).retryAfterSeconds;

		expect(await wait({ 'Retry-After': '12' })).toBe(12);
		expect(await wait({ 'retry-after': '0.4' })).toBe(1);
		expect(await wait({ 'retry-after': 'Wed, 21 Oct 2026 07:28:00 GMT' })).toBeNull();
		expect(await wait({})).toBeNull();
	});

	it('tells the reason of a conflict and the fields that are not valid', async () => {
		const conflict = await failureOf(clientWith(refusal(409, { type: 'conflict', reason: 'day_closed' })).client.get('/me', asIs));
		const invalid = await failureOf(clientWith(refusal(400, { type: 'validation', fields: ['title', 7, 'notes'] })).client.get('/me', asIs));

		expect(conflict.reason).toBe('day_closed');
		expect(invalid.fields).toEqual(['title', 'notes']);
	});

	it('says unexpected when the answer cannot be read', async () => {
		const { client } = clientWith(respond(200, '<html>'));
		const failure = await failureOf(
			client.get('/me', () => {
				throw new Error(`not what was expected: ${KEY}`);
			}),
		);

		expect(failure.kind).toBe('unexpected');
		expect(failure.message).not.toContain(KEY);
	});

	it('reads a request that hangs as offline', async () => {
		vi.useFakeTimers();
		const hanging: HttpFunction = () => new Promise(() => undefined);
		const failure = failureOf(new ServerClient(withTimeout(hanging, 15_000), () => CONNECTION).get('/me', asIs));

		await vi.advanceTimersByTimeAsync(15_000);

		expect((await failure).kind).toBe('offline');
	});

	afterEach(() => {
		vi.useRealTimers();
	});
});

describe('ServerClient: the key (H3 S2)', () => {
	it.each([
		['http://game.example.org', 'bad-address'],
		['', 'bad-address'],
		['game.example.org', 'bad-address'],
	])('sends nothing to %j', async (address, kind) => {
		const { client, http } = clientWith(respond(200, null), { ...CONNECTION, address });

		expect((await failureOf(client.get('/me', asIs))).kind).toBe(kind);
		expect(http.requests).toEqual([]);
	});

	it.each([
		{ ...CONNECTION, key: '' },
		{ ...CONNECTION, userId: ' ' },
		{ ...CONNECTION, key: 'clé' },
		{ ...CONNECTION, key: 'two\nlines' },
		{ ...CONNECTION, userId: 'user\u200b' },
	])('sends nothing when a header cannot carry what was typed', async (connection) => {
		const { client, http } = clientWith(respond(200, null), connection);

		expect((await failureOf(client.get('/me', asIs))).kind).toBe('unauthorized');
		expect(http.requests).toEqual([]);
	});

	it('never says it in a failure, whatever the network or the server answered', async () => {
		for (const outcome of [new Error(`failed with ${KEY}`), refusal(409, { type: 'conflict', reason: KEY }), refusal(400, { type: 'validation', fields: ['title', `field ${KEY}`] }), refusal(401, { type: 'unauthorized' }), respond(500, KEY)]) {
			const failure = await failureOf(clientWith(outcome).client.get('/me', asIs));

			expect(`${failure.message} ${String(failure.stack)} ${JSON.stringify(failure)} ${String((failure as Error & { cause?: unknown }).cause)}`).not.toContain(KEY);
		}
	});
});
