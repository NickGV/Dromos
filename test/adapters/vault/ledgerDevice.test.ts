import { describe, expect, it } from 'vitest';
import { LedgerDevice } from '../../../src/adapters/vault/ledgerDevice';
import { InMemoryDeviceStore } from '../../fakes/InMemoryDeviceStore';

// perf-improvements S1: generated once, on the first ledger write, kept in the device store.
describe('LedgerDevice', () => {
	it('generates the name on first use and keeps it under ledger.device', () => {
		const store = new InMemoryDeviceStore();
		const device = new LedgerDevice(store, () => 'phone', () => 0);

		expect(device.name()).toBe('phone-0000');
		expect(store.writes).toEqual([['ledger.device', 'phone-0000']]);
	});

	it('reuses the stored name, even when the device now reports another kind', () => {
		const store = new InMemoryDeviceStore({ 'ledger.device': 'desktop-ab12' });
		const device = new LedgerDevice(store, () => 'tablet', () => 0.9);

		expect(device.name()).toBe('desktop-ab12');
		expect(store.writes).toEqual([]);
	});

	it('does not touch the store before the name is asked for', () => {
		const store = new InMemoryDeviceStore();

		new LedgerDevice(store, () => 'phone', Math.random);

		expect(store.writes).toEqual([]);
	});

	it('replaces a stored value that is not a device name', () => {
		const store = new InMemoryDeviceStore({ 'ledger.device': '../../etc' });

		expect(new LedgerDevice(store, () => 'desktop', () => 0).name()).toBe('desktop-0000');
	});

	it('answers the same name every time in a session', () => {
		const device = new LedgerDevice(new InMemoryDeviceStore(), () => 'phone', Math.random);

		expect(device.name()).toBe(device.name());
	});

	it.each([undefined, 5, '', 'Desktop-ABCD', 'phone-k3x9x', 'phone-k3x', '../x-abcd', { a: 1 }, 'desktop-abcd\n'])('regenerates over the stored value %j, and writes only the device store', (bad) => {
		const writes: unknown[] = [];
		const device = new LedgerDevice({ read: () => bad, write: (key, value) => writes.push([key, value]) }, () => 'phone', () => 0.5);

		const name = device.name();

		expect(name).toMatch(/^phone-[0-9a-z]{4}$/);
		expect(writes).toEqual([['ledger.device', name]]);
	});
});
