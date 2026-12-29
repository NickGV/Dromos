import { describe, expect, it } from 'vitest';
import { ToldLevels } from '../../src/application/ToldLevels';
import { InMemoryDeviceStore } from '../fakes/InMemoryDeviceStore';

const levels = (character: number) => ({ curves: 'c', character, skills: { lector: 2 } });

describe('ToldLevels (H3 S8)', () => {
	it('gives back what was told, also in another session, and the highest level there was', () => {
		const store = new InMemoryDeviceStore();
		const told = new ToldLevels(store, () => 'me');
		expect(told.read()).toBeNull();

		told.write(levels(4));
		told.write(levels(3));

		expect(new ToldLevels(store, () => 'me').read()).toEqual({ ...levels(3), highest: 4 });
	});

	it('knows nothing of another account', () => {
		let account = 'me';
		const told = new ToldLevels(new InMemoryDeviceStore(), () => account);
		told.write(levels(9));

		account = 'other';
		expect(told.read()).toBeNull();
		told.write(levels(2));
		expect(told.read()?.highest).toBe(2);
	});

	it.each([['a text'], [{ account: 'me' }], [{ account: 'me', curves: 'c', character: '3', highest: 3, skills: {} }], [{ account: 'me', curves: 'c', character: 3, highest: 3, skills: [] }], [{ account: 'me', character: 3, highest: 3, skills: {} }]])(
		'reads %j as nothing told',
		(kept) => {
			expect(new ToldLevels(new InMemoryDeviceStore({ 'server-told': kept }), () => 'me').read()).toBeNull();
		},
	);
});
