import { describe, expect, it } from 'vitest';
import type { PurchaseOutcome, ShopSnapshot } from '../../src/application';
import { createTranslator } from '../../src/i18n';
import { purchaseConfirmView, purchaseMessage, shopView } from '../../src/ui/presenters/shopView';
import { aReward } from '../fakes/rewards';

const en = createTranslator('en');
const es = createTranslator('es');

const COFFEE = aReward('r-coffee', 'Coffee out', 20, { notes: 'At the corner café' });
const BOOK = aReward('r-book', 'A new book', 175);
const ROW = { date: '2026-11-11', kind: 'purchase', what: 'Coffee out', gold: -20, level: null, offer: null } as const;

const ready = (gold: number, rewards = [COFFEE, BOOK]): ShopSnapshot => ({ status: { kind: 'ready' }, gold, rewards, purchases: [], movements: [], offers: [], offersUnreadable: [] });
/** What a device that has never heard from the server shows. */
const unknown = (status: ShopSnapshot['status']): ShopSnapshot => ({ status, gold: null, rewards: null, purchases: null, movements: null, offers: [], offersUnreadable: [] });

describe('shopView: the gold (M10 S1, S4)', () => {
	it('shows the gold as a whole number, named in words for screen readers', () => {
		const view = shopView(ready(124.62), null, en);

		expect(view.title).toBe('Shop');
		expect(view.gold).toEqual({ amount: '124', label: 'Your gold: 124 gold' });
	});

	it('names it in Spanish too', () => {
		expect(shopView(ready(1), null, es).gold).toEqual({ amount: '1', label: 'Tu oro: 1 moneda de oro' });
		expect(shopView(ready(30), null, es).gold?.label).toBe('Tu oro: 30 monedas de oro');
	});

	it('shows no gold while reading, and says it is reading', () => {
		const view = shopView(null, null, en);

		expect(view.gold).toBeNull();
		expect(view.rewards).toBeNull();
		expect(view.note).toEqual({ text: 'Reading your gold and rewards…', tone: 'quiet' });
	});
});

describe('shopView: the rewards (M10 S1)', () => {
	it('lists each reward with its name, its notes and its price, and a button that names what it buys and its price', () => {
		const rows = shopView(ready(124.62), null, en).rewards?.rows ?? [];

		expect(rows.map(({ name, notes, price, priceLabel }) => ({ name, notes, price, priceLabel }))).toEqual([
			{ name: 'Coffee out', notes: 'At the corner café', price: '20', priceLabel: '20 gold' },
			{ name: 'A new book', notes: null, price: '175', priceLabel: '175 gold' },
		]);
		expect(rows[0]?.buy).toEqual({ text: 'Buy', ariaLabel: 'Buy Coffee out for 20 gold', enabled: true, reason: null, busy: false });
		expect(rows[0]?.until).toBeNull();
	});

	it('does not let a reward dearer than the gold be bought, and says how much is missing', () => {
		const book = shopView(ready(124.62), null, en).rewards?.rows[1];

		expect(book?.buy?.enabled).toBe(false);
		expect(book?.buy?.reason).toBe('You need 51 more gold');
		expect(shopView(ready(174), null, es).rewards?.rows[1]?.buy?.reason).toBe('Te falta 1 moneda de oro');
	});

	it('marks the reward being bought as busy and holds every other button meanwhile', () => {
		const rows = shopView(ready(500), 'reward:r-coffee', en).rewards?.rows ?? [];

		expect(rows[0]?.buy).toEqual({ text: 'Buying…', ariaLabel: 'Buy Coffee out for 20 gold', enabled: false, reason: null, busy: true });
		expect(rows[1]?.buy).toMatchObject({ enabled: false, busy: false, reason: null });
	});

	it('says when there are no rewards', () => {
		expect(shopView(ready(10, []), null, en).rewards).toEqual({ title: 'Your rewards', rows: [], empty: 'You have no rewards yet.' });
	});

	it('lets nothing be bought without an answer of the server, and says why, over what this device remembers', () => {
		const cases = [
			[{ kind: 'reading' }, 'Reading your gold and rewards…', 'quiet'],
			[{ kind: 'offline' }, 'Your server cannot be reached, so nothing can be bought now. Select Sync to try again.', 'warning'],
			[{ kind: 'not-configured' }, 'Connect your server to shop: write its address, your user ID and your key in the Dromos settings.', 'warning'],
			[{ kind: 'unauthorized' }, 'The server did not let Dromos in: check the address, the user ID and the key in the Dromos settings.', 'error'],
			[{ kind: 'rate-limited', retryAfterSeconds: 30 }, 'Too many requests to the server: wait 30 seconds, then select Sync.', 'warning'],
			[{ kind: 'error' }, 'Could not read the shop from the server. Try Sync again in a few minutes.', 'error'],
		] as const;
		for (const [status, text, tone] of cases) {
			expect(shopView(unknown(status), null, en)).toMatchObject({ note: { text, tone }, gold: null, rewards: null });

			const view = shopView({ ...ready(124), status }, null, en);
			expect(view).toMatchObject({ note: { text, tone }, gold: { amount: '124' } });
			expect(view.rewards?.rows.map(({ name, buy }) => [name, buy])).toEqual([
				['Coffee out', null],
				['A new book', null],
			]);
		}
	});
});

describe('purchaseConfirmView (M10 S1)', () => {
	it('names the reward, its price and the gold left after it', () => {
		expect(purchaseConfirmView({ name: 'Coffee out', price: 20 }, 124.62, en)).toEqual({
			label: 'Confirm the purchase',
			title: 'Buy Coffee out?',
			lines: [
				{ term: 'Price', value: '20 gold' },
				{ term: 'Gold left after', value: '104 gold' },
			],
			confirm: 'Buy',
			cancel: 'Cancel',
		});
	});

	it('speaks Spanish', () => {
		expect(purchaseConfirmView({ name: 'Café', price: 1 }, 3, es)).toMatchObject({ title: '¿Comprar Café?', lines: [{ term: 'Precio', value: '1 moneda de oro' }, { term: 'Oro que te queda', value: '2 monedas de oro' }], confirm: 'Comprar', cancel: 'Cancelar' });
	});
});

describe('purchaseMessage (M10 S1)', () => {
	const message = (outcome: PurchaseOutcome) => purchaseMessage(outcome, en);

	it('says what was bought and the gold left', () => {
		expect(message({ kind: 'bought', item: COFFEE, gold: 104, entry: ROW })).toBe('Bought Coffee out. You have 104 gold left.');
	});

	it('says why nothing was bought', () => {
		expect(message({ kind: 'too-dear', item: BOOK, gold: 60 })).toBe('A new book costs 175 gold and you have 60 gold. Nothing was bought.');
		expect(message({ kind: 'gone', item: COFFEE })).toBe('Coffee out is not there any more. Nothing was bought.');
		expect(message({ kind: 'failed', item: COFFEE, status: { kind: 'unauthorized' } })).toBe('The server refused the purchase: check the key in the Dromos settings. Nothing was bought.');
		expect(message({ kind: 'failed', item: COFFEE, status: { kind: 'rate-limited', retryAfterSeconds: 1 } })).toBe('Too many requests to the server: wait 1 second and try again. Nothing was bought.');
	});

	it('does not claim nothing was bought when the server did not say it', () => {
		expect(message({ kind: 'failed', item: COFFEE, status: { kind: 'error' } })).toBe('The server could not complete the purchase. Look at your last purchases before buying again.');
		expect(message({ kind: 'failed', item: COFFEE, status: { kind: 'offline' } })).toBe('Your server did not answer. Look at your last purchases before buying again.');
	});

	it('says nothing for a click that came while another purchase ran', () => {
		expect(message({ kind: 'busy' })).toBeNull();
	});

	it('says an offer was already bought (M10 S2)', () => {
		expect(message({ kind: 'already-bought', item: { name: 'A book of the week', price: 40 } })).toBe('You already bought A book of the week.');
		expect(purchaseMessage({ kind: 'already-bought', item: { name: 'Un libro', price: 40 } }, es)).toBe('Ya compraste Un libro.');
	});
});

describe('shopView: the last purchases (M10 S3, S4)', () => {
	const purchases = [
		{ date: '2026-11-11', kind: 'purchase', what: 'Coffee out', gold: -20, level: null, offer: null },
		{ date: '2026-11-09', kind: 'purchase', what: 'A book of the week', gold: -75, level: null, offer: 'book-week' },
	] as const;

	it('lists each purchase with its day, what it was and the gold it took, in words too', () => {
		const view = shopView({ ...ready(124), purchases }, null, en);

		expect(view.purchases).toEqual({
			title: 'Last purchases',
			rows: [
				{ key: '0', date: '11 Nov', what: 'Coffee out', gold: '−20', goldLabel: '20 gold spent' },
				{ key: '1', date: '9 Nov', what: 'A book of the week', gold: '−75', goldLabel: '75 gold spent' },
			],
			empty: null,
		});
	});

	it('shows them offline too, and says when there are none', () => {
		expect(shopView({ ...unknown({ kind: 'offline' }), purchases }, null, en).purchases?.rows).toHaveLength(2);
		expect(shopView(ready(10), null, en).purchases).toMatchObject({ rows: [], empty: 'Nothing bought yet.' });
		expect(shopView(ready(10), null, es).purchases).toMatchObject({ title: 'Últimas compras', empty: 'Aún no has comprado nada.' });
	});

	it('does not say there are none on a device that has never known them', () => {
		expect(shopView(unknown({ kind: 'offline' }), null, en).purchases).toMatchObject({ rows: [], empty: 'Your purchases will show here once your server answers.' });
		expect(shopView(unknown({ kind: 'offline' }), null, es).purchases).toMatchObject({ empty: 'Tus compras aparecerán aquí cuando tu servidor responda.' });
	});

	it('has nothing to show while the shop is read', () => {
		expect(shopView(null, null, en).purchases).toBeNull();
	});
});

describe("shopView: Esdras's offers (M10 S2)", () => {
	const BOOK_WEEK = { id: 'book-week', offer: 'A book of the week', price: 40, why: 'Five days of reading in a row', until: '2026-11-20' } as const;
	const WALK = { id: 'walk', offer: 'A long walk', price: 150, why: null, until: null } as const;

	it('lists each offer with its why, its price and its last day, and a button that names it and its price', () => {
		const offers = shopView({ ...ready(124.62), offers: [BOOK_WEEK, WALK] }, null, en).offers;

		expect(offers?.title).toBe("Esdras's offers");
		expect(offers?.rows.map(({ key, name, notes, priceLabel, until }) => ({ key, name, notes, priceLabel, until }))).toEqual([
			{ key: 'offer:book-week', name: 'A book of the week', notes: 'Five days of reading in a row', priceLabel: '40 gold', until: 'Until 20 Nov' },
			{ key: 'offer:walk', name: 'A long walk', notes: null, priceLabel: '150 gold', until: null },
		]);
		expect(offers?.rows[0]?.buy).toMatchObject({ ariaLabel: 'Buy A book of the week for 40 gold', enabled: true });
		expect(offers?.rows[1]?.buy).toMatchObject({ enabled: false, reason: 'You need 26 more gold' });
	});

	it('speaks Spanish', () => {
		const offers = shopView({ ...ready(124.62), offers: [BOOK_WEEK] }, null, es).offers;

		expect(offers?.title).toBe('Ofertas de Esdras');
		expect(offers?.rows[0]?.until).toBe('Hasta el 20 nov');
	});

	it('says when Esdras has none, and which rows of Shop.md it could not read', () => {
		const view = shopView({ ...ready(10), offersUnreadable: [{ path: 'Dromos/Shop.md', line: 7, text: '| x |' }] }, null, en);

		expect(view.offers).toEqual({ title: "Esdras's offers", rows: [], empty: 'Esdras has no offers right now.', unreadable: '1 row of Dromos/Shop.md could not be read (line 7).' });
	});

	it('shows the offers offline without a button to buy them', () => {
		const view = shopView({ ...unknown({ kind: 'offline' }), offers: [BOOK_WEEK] }, null, en);

		expect(view.offers?.rows.map((row) => row.name)).toEqual(['A book of the week']);
		expect(view.offers?.rows[0]?.buy).toBeNull();
	});
});

describe('shopView: the movements of gold (M14 H3 S18)', () => {
	type Movement = NonNullable<ShopSnapshot['movements']>[number];
	const moved = (kind: Movement['kind'], what: string, gold: number, level: number | null = null): Movement => ({ date: '2026-11-11', kind, what, gold, level });
	const rows = (movement: Movement, t = en) => shopView({ ...ready(124), movements: [movement] }, null, t).movements?.rows.map(({ what, gold, goldLabel }) => [what, gold, goldLabel])[0];

	it('lists each movement with its day, what it was and its gold with the sign', () => {
		const movements = [moved('task', 'Call the bank', 2), { ...moved('purchase', 'A film', -4), date: '2026-11-09' }];

		expect(shopView({ ...ready(124), movements }, null, en).movements).toEqual({
			title: 'Gold movements',
			rows: [
				{ key: '0', date: '11 Nov', what: 'Call the bank', gold: '+2', goldLabel: '2 gold earned' },
				{ key: '1', date: '9 Nov', what: 'A film', gold: '−4', goldLabel: '4 gold spent' },
			],
			empty: null,
		});
	});

	it('says where the gold of each kind came from, or why it left', () => {
		expect(rows(moved('habit', 'Screen time', 1))).toEqual(['Screen time', '+1', '1 gold earned']);
		expect(rows(moved('habit', 'Screen time', -5))).toEqual(['Screen time', '−5', '5 gold lost']);
		expect(rows(moved('streak', 'Read', 5))).toEqual(['Streak: Read', '+5', '5 gold earned']);
		expect(rows(moved('bonus', 'Level 3', 30, 3))).toEqual(['Level 3 bonus', '+30', '30 gold earned']);
		expect(rows(moved('opening', 'Habitica', -82))).toEqual(['Adjustment from Habitica', '−82', '82 gold lost']);
	});

	it('tells what was taken back from what was done', () => {
		expect(rows(moved('task', 'Call the bank', -1))).toEqual(['Undone: Call the bank', '−1', '1 gold lost']);
		expect(rows(moved('streak', 'Read', -5))).toEqual(['Streak undone: Read', '−5', '5 gold lost']);
	});

	it('says it in Spanish too', () => {
		expect(rows(moved('bonus', 'Level 3', 30, 3), es)).toEqual(['Bono del nivel 3', '+30', '30 monedas de oro ganadas']);
		expect(rows(moved('streak', 'Leer', 5), es)?.[0]).toBe('Racha: Leer');
		expect(rows(moved('streak', 'Leer', -5), es)?.[0]).toBe('Racha deshecha: Leer');
		expect(rows(moved('task', 'Llamar al banco', -1), es)).toEqual(['Deshecho: Llamar al banco', '−1', '1 moneda de oro perdida']);
		expect(rows(moved('opening', 'Habitica', 90), es)?.[0]).toBe('Ajuste desde Habitica');
	});

	it('names a bonus as the server does when it says no level', () => {
		expect(rows(moved('bonus', 'A gift', 5))?.[0]).toBe('A gift');
	});

	it('shows them offline too, and says when there are none or it has never known them', () => {
		expect(shopView({ ...unknown({ kind: 'offline' }), movements: [moved('task', 'Run', 2)] }, null, en).movements?.rows).toHaveLength(1);
		expect(shopView(ready(10), null, en).movements).toMatchObject({ rows: [], empty: 'No gold has moved yet.' });
		expect(shopView(ready(10), null, es).movements).toMatchObject({ title: 'Movimientos de oro', empty: 'Aún no se ha movido oro.' });
		expect(shopView(unknown({ kind: 'offline' }), null, en).movements).toMatchObject({ rows: [], empty: 'The movements of your gold will show here once your server answers.' });
		expect(shopView(unknown({ kind: 'offline' }), null, es).movements).toMatchObject({ empty: 'Los movimientos de tu oro aparecerán aquí cuando tu servidor responda.' });
		expect(shopView(null, null, en).movements).toBeNull();
	});
});
