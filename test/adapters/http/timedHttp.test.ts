import { describe, expect, it } from 'vitest';
import { PerfLog } from '../../../src/application/diagnostics/PerfLog';
import { HABITICA_BASE_URL } from '../../../src/adapters/habitica/HabiticaClient';
import { sanitizeEndpoint, timedHttp } from '../../../src/adapters/http/timedHttp';
import type { HttpFunction, HttpRequest, HttpResponse } from '../../../src/adapters/http/http';
import { FixedClock } from '../../fakes/FixedClock';
import { InMemoryDeviceStore } from '../../fakes/InMemoryDeviceStore';

const TOKEN = 'tok-3f9c1d52-aaaa-bbbb-cccc-0123456789ab';
const USER = '11111111-2222-3333-4444-555555555555';
const TASK = '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d';

function setup(inner: HttpFunction) {
	let tick = 0;
	const now = () => (tick += 40);
	const log = new PerfLog({ now, clock: new FixedClock(new Date('2026-12-16T10:00:00.000Z'), '2026-12-16'), store: new InMemoryDeviceStore() });
	return { log, http: timedHttp(inner, log, now) };
}

function request(path: string, method: HttpRequest['method'] = 'GET'): HttpRequest {
	return { url: `${HABITICA_BASE_URL}${path}`, method, headers: { 'x-api-user': USER, 'x-api-key': TOKEN }, body: JSON.stringify({ secret: TOKEN }) };
}

const ok: HttpResponse = { status: 200, json: { success: true, data: [] }, headers: { 'x-ratelimit-remaining': '29' } };

describe('sanitizeEndpoint', () => {
	it.each([
		['/tasks/user', '/tasks/user'],
		[`/tasks/${TASK}/score/up`, '/tasks/:id/score/up'],
		[`/tasks/${TASK.toUpperCase()}`, '/tasks/:id'],
		['/tasks/dromos-offer-12345678', '/tasks/:id'],
		['/tasks/potion', '/tasks/:id'],
		['/user/buy/12345', '/user/buy/:id'],
		['/tasks/user?type=dailys', '/tasks/user?type=dailys'],
		['/tasks/user?type=completedTodos', '/tasks/user?type=completedTodos'],
		[`/tasks/user?id=${TASK}&type=todos`, '/tasks/user?id=:id&type=todos'],
		['/tasks/user?since=2026-12-16', '/tasks/user?since=:id'],
		['/user?userFields=stats', '/user?userFields=stats'],
	])('%s -> %s', (path, expected) => {
		expect(sanitizeEndpoint(`${HABITICA_BASE_URL}${path}`)).toBe(expected);
	});

	it('falls back to the path of a URL outside the Habitica base', () => {
		expect(sanitizeEndpoint(`https://example.org/api/v3/tasks/${TASK}`)).toBe('/api/:id/tasks/:id');
	});

	it.each([
		['/v1/state', '/v1/state'],
		[`/v1/tasks/${TASK}/complete`, '/v1/tasks/:id/complete'],
		[`/v1/tasks/${TASK}/checklist/${TASK}/tick`, '/v1/tasks/:id/checklist/:id/tick'],
		[`/v1/tasks?ids=${TASK},${TASK}`, '/v1/tasks?ids=:id'],
		['/v1/ledger?from=2026-12-01&to=2026-12-29', '/v1/ledger?from=:id&to=:id'],
		['/v1/skills/desarrollador', '/v1/skills/:id'],
		['/v1/keys/phone', '/v1/keys/:id'],
	])('hides what names something of the user in the own server: %s -> %s', (path, expected) => {
		expect(sanitizeEndpoint(`https://game.example.org${path}`)).toBe(expected);
	});

	it('never throws on something that is not a URL', () => {
		expect(sanitizeEndpoint('not a url')).toBe('(unparsed)');
	});
});

describe('timedHttp', () => {
	it('records method, sanitized endpoint, status and duration, and returns the response unchanged', async () => {
		const { http, log } = setup(() => Promise.resolve(ok));
		await expect(http(request(`/tasks/${TASK}/score/up`, 'POST'))).resolves.toBe(ok);
		expect(log.snapshot().requests).toMatchObject([{ method: 'POST', endpoint: '/tasks/:id/score/up', status: 200, ms: 40 }]);
	});

	it('records an error status as such', async () => {
		const { http, log } = setup(() => Promise.resolve({ status: 429, json: null, headers: {} }));
		await http(request('/tasks/user'));
		expect(log.snapshot().requests[0]?.status).toBe(429);
	});

	it("records 'failed' when the inner function rejects, and rethrows the same error", async () => {
		const boom = new Error('network down');
		const { http, log } = setup(() => Promise.reject(boom));
		await expect(http(request('/user'))).rejects.toBe(boom);
		expect(log.snapshot().requests).toMatchObject([{ method: 'GET', endpoint: '/user', status: 'failed' }]);
	});

	it('forwards the request untouched, headers included', async () => {
		const seen: HttpRequest[] = [];
		const { http } = setup((req) => {
			seen.push(req);
			return Promise.resolve(ok);
		});
		const sent = request('/user');
		await http(sent);
		expect(seen).toEqual([sent]);
	});

	it('never reads the headers or the body: no secret appears in anything recorded', async () => {
		const trapped = {
			url: `${HABITICA_BASE_URL}/tasks/user?type=dailys`,
			method: 'GET' as const,
			get headers(): Readonly<Record<string, string>> {
				throw new Error('headers were read');
			},
			get body(): string {
				throw new Error('body was read');
			},
		};
		const response = {
			status: 200,
			get json(): unknown {
				throw new Error('json was read');
			},
			get headers(): Readonly<Record<string, string>> {
				throw new Error('response headers were read');
			},
		};
		const { http, log } = setup(() => Promise.resolve(response));
		await http(trapped);
		const recorded = JSON.stringify(log.snapshot());
		expect(recorded).not.toContain(TOKEN);
		expect(recorded).not.toContain(USER);
	});

	it('records no token or user id even when the URL carries them', async () => {
		const { http, log } = setup(() => Promise.resolve(ok));
		await http(request(`/tasks/user?apiKey=${TOKEN}&user=${USER}`));
		const recorded = JSON.stringify(log.snapshot());
		expect(recorded).not.toContain(TOKEN);
		expect(recorded).not.toContain(USER);
	});
});
