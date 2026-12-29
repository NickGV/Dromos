import { describe, expect, it } from 'vitest';
import { DromosServer } from '../../../src/adapters/server/DromosServer';
import { ServerClient } from '../../../src/adapters/server/ServerClient';
import { serverFixture } from '../../fixtures/server';
import { FakeHttp, respond } from '../http/FakeHttp';

const URL = 'https://game.example.org/v1/me';

function serverAnswering(json: unknown): DromosServer {
	const http = new FakeHttp().on(URL, respond(200, json));
	return new DromosServer(new ServerClient(http.send, () => ({ address: 'https://game.example.org', userId: 'u', key: 'k' })));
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
		return { http, server: new DromosServer(new ServerClient(http.send, () => ({ address: 'https://game.example.org', userId: 'u', key: 'k' }))) };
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
});
