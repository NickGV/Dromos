import { describe, expect, it, vi } from 'vitest';
import { DeviceGameMemory } from '../../../src/adapters/server/DeviceGameMemory';
import { ledgerFrom, purseFrom, stateFrom, tasksFrom } from '../../../src/adapters/server/gameAnswers';
import type { RememberedGame } from '../../../src/ports';
import { InMemoryDeviceStore } from '../../fakes/InMemoryDeviceStore';
import { serverFixture } from '../../fixtures/server';

const readAt = new Date('2026-12-02T15:00:00.000Z');
const UNKNOWN = '00000000-0000-4000-8000-000000000099';
const remembered = async (): Promise<RememberedGame> => ({
	state: stateFrom(await serverFixture('state')),
	readAt,
	ledger: { version: 20, rows: ledgerFrom(await serverFixture('ledger')) },
	purse: { version: 19, ...purseFrom(await serverFixture('purse')) },
	linked: { version: 18, tasks: tasksFrom(await serverFixture('tasks')), unknown: [UNKNOWN] },
});

/** What the device keeps goes through JSON, as Obsidian's storage does. */
class JsonDeviceStore extends InMemoryDeviceStore {
	override write(key: string, value: unknown): void {
		super.write(key, JSON.parse(JSON.stringify(value)));
	}
}

describe('DeviceGameMemory (H3 S5)', () => {
	it('gives back on the next start what it was told', async () => {
		const store = new JsonDeviceStore();
		const game = await remembered();

		new DeviceGameMemory(store).remember('me', game);

		expect(new DeviceGameMemory(store).recall('me')).toEqual(game);
	});

	it('remembers a state on its own', async () => {
		const store = new JsonDeviceStore();
		const game = { ...(await remembered()), ledger: null, purse: null, linked: null };
		new DeviceGameMemory(store).remember('me', game);

		expect(new DeviceGameMemory(store).recall('me')).toEqual(game);
	});

	it('remembers nothing for another account, and something again for the first one', async () => {
		const memory = new DeviceGameMemory(new JsonDeviceStore());
		memory.remember('me', await remembered());

		expect(memory.recall('someone')).toBeNull();
		expect(memory.recall('me')?.state.version).toBe(20);
	});

	it('reads the device once, not on every question', async () => {
		const store = new JsonDeviceStore();
		new DeviceGameMemory(store).remember('me', await remembered());
		const read = vi.spyOn(store, 'read');
		const memory = new DeviceGameMemory(store);

		expect(memory.recall('me')).toBe(memory.recall('me'));
		expect(read).toHaveBeenCalledTimes(4);
	});

	it.each([null, 'text', {}, { account: 'me' }, { account: 'me', readAt: 'never', state: {} }])('remembers nothing when the device kept %j', (kept) => {
		expect(new DeviceGameMemory(new InMemoryDeviceStore({ 'server-state': kept })).recall('me')).toBeNull();
	});

	it.each([
		['ledger', { account: 'me', version: 20, rows: 'gone' }],
		['purse', { account: 'me', version: 20, offersBought: [] }],
		['linked', { account: 'me', version: 20, tasks: [], unknown: [7] }],
		['ledger', { account: 'someone', version: 20, rows: [] }],
		['linked', null],
	])('keeps the rest when what it kept of the %s is %j', async (part, kept) => {
		const store = new JsonDeviceStore();
		new DeviceGameMemory(store).remember('me', await remembered());
		store.write(part === 'linked' ? 'server-tasks' : `server-${part}`, kept);

		expect(new DeviceGameMemory(store).recall('me')).toEqual({ ...(await remembered()), [part]: null });
	});

	it('writes only what changed', async () => {
		const store = new JsonDeviceStore();
		const memory = new DeviceGameMemory(store);
		const game = await remembered();
		memory.remember('me', game);
		const write = vi.spyOn(store, 'write');

		memory.remember('me', { ...game, purse: { version: 21, offersBought: [], entries: [] } });

		expect(write.mock.calls.map(([key]) => key)).toEqual(['server-purse']);
	});

	it('leaves nothing of the account before', async () => {
		const store = new JsonDeviceStore();
		const memory = new DeviceGameMemory(store);
		memory.remember('me', await remembered());
		memory.remember('someone', { ...(await remembered()), ledger: null, purse: null, linked: null });

		expect([store.read('server-ledger'), store.read('server-purse'), store.read('server-tasks')]).toEqual([null, null, null]);
		expect(new DeviceGameMemory(store).recall('me')).toBeNull();
	});
});
