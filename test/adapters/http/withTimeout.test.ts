import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HttpFunction, HttpRequest } from '../../../src/adapters/http/http';
import { withTimeout } from '../../../src/adapters/http/withTimeout';
import { ServerClient } from '../../../src/adapters/server/ServerClient';
import { GameServerError } from '../../../src/ports';

const REQUEST: HttpRequest = { url: 'https://game.example.org/v1/state', method: 'GET', headers: {} };

describe('withTimeout: a hung request reads as offline', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});
	afterEach(() => {
		vi.useRealTimers();
	});

	it('rejects a request that does not settle in time, so the client says it is offline', async () => {
		const hanging: HttpFunction = () => new Promise(() => undefined);
		const client = new ServerClient(withTimeout(hanging, 15_000), () => ({ address: 'https://game.example.org', userId: 'u', key: 'k' }));
		const outcome = client.get('/state', (json) => json).then(
			() => null,
			(reason: unknown) => reason,
		);
		await vi.advanceTimersByTimeAsync(15_000);
		const error = await outcome;
		expect(error).toBeInstanceOf(GameServerError);
		expect((error as GameServerError).kind).toBe('offline');
	});

	it('passes through a response that arrives in time and clears its timer', async () => {
		const ok: HttpFunction = () => Promise.resolve({ status: 200, headers: {}, json: {} });
		const response = await withTimeout(ok, 15_000)(REQUEST);
		expect(response.status).toBe(200);
		expect(vi.getTimerCount()).toBe(0);
	});

	it('passes through a network failure and clears its timer', async () => {
		const failing: HttpFunction = () => Promise.reject(new Error('net::ERR_INTERNET_DISCONNECTED'));
		await expect(withTimeout(failing, 15_000)(REQUEST)).rejects.toThrow('net::ERR_INTERNET_DISCONNECTED');
		expect(vi.getTimerCount()).toBe(0);
	});
});
