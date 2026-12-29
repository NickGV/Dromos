import { describe, expect, it, vi } from 'vitest';
import { DeviceGameMemory } from '../../../src/adapters/server/DeviceGameMemory';
import { ledgerFrom, stateFrom } from '../../../src/adapters/server/gameAnswers';
import type { RememberedGame } from '../../../src/ports';
import { InMemoryDeviceStore } from '../../fakes/InMemoryDeviceStore';
import { serverFixture } from '../../fixtures/server';

const readAt = new Date('2026-12-02T15:00:00.000Z');
const remembered = async (): Promise<RememberedGame> => ({ state: stateFrom(await serverFixture('state')), readAt, ledger: { version: 20, rows: ledgerFrom(await serverFixture('ledger')) } });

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

	it('remembers a state without a ledger', async () => {
		const store = new JsonDeviceStore();
		const game = { ...(await remembered()), ledger: null };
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
		expect(read).toHaveBeenCalledTimes(1);
	});

	it.each([null, 'text', {}, { account: 'me' }, { account: 'me', readAt: 'never', state: {}, ledger: null }])('remembers nothing when the device kept %j', (kept) => {
		expect(new DeviceGameMemory(new InMemoryDeviceStore({ 'server-game': kept })).recall('me')).toBeNull();
	});

	it('keeps the state when only the ledger cannot be read', async () => {
		const store = new JsonDeviceStore();
		new DeviceGameMemory(store).remember('me', await remembered());
		const kept = store.read('server-game') as { ledger: { rows: unknown } };
		kept.ledger.rows = 'gone';

		expect(new DeviceGameMemory(store).recall('me')).toEqual({ ...(await remembered()), ledger: null });
	});
});
