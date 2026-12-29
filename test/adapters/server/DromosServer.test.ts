import { describe, expect, it } from 'vitest';
import { DromosServer } from '../../../src/adapters/server/DromosServer';
import { ServerClient } from '../../../src/adapters/server/ServerClient';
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
