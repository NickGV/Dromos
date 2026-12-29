import { describe, expect, it, vi } from 'vitest';
import { CheckServer } from '../../src/application/CheckServer';
import { GameServerError } from '../../src/ports/GameServerError';

const KEY = { name: 'phone', permissions: ['read', 'play', 'edit'] } as const;

describe('CheckServer (H3 S2)', () => {
	it('answers with the key the server knows', async () => {
		const check = new CheckServer({ server: { whoAmI: () => Promise.resolve(KEY) }, isConfigured: () => true });

		expect(await check.execute()).toEqual({ kind: 'connected', key: KEY });
	});

	it('asks nothing while something is missing in the settings', async () => {
		const whoAmI = vi.fn(() => Promise.resolve(KEY));

		expect(await new CheckServer({ server: { whoAmI }, isConfigured: () => false }).execute()).toEqual({ kind: 'not-configured' });
		expect(whoAmI).not.toHaveBeenCalled();
	});

	it('answers with the failure, and never rejects', async () => {
		const failing = (error: Error) => new CheckServer({ server: { whoAmI: () => Promise.reject(error) }, isConfigured: () => true }).execute();

		expect(await failing(new GameServerError('rate-limited', { retryAfterSeconds: 9 }))).toEqual({ kind: 'failed', failure: 'rate-limited', retryAfterSeconds: 9 });
		expect(await failing(new Error('boom'))).toEqual({ kind: 'failed', failure: 'unexpected', retryAfterSeconds: null });
	});
});
