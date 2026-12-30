import { isValidElement, type ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import type { ShopSnapshot } from '../../src/application';
import type { CardModalOptions } from '../../src/ui/containers/LibraryPanel';
import { afterConfirming, askToConfirm, rewardsAfter, shopAfter } from '../../src/ui/containers/shopActions';
import { aReward } from '../fakes/rewards';

/** Opens a fake card: records what it was opened with and whether it was closed. */
function fakeCard() {
	const opened: CardModalOptions[] = [];
	let closed = 0;
	const open = (options: CardModalOptions) => {
		opened.push(options);
		return {
			show: () => undefined,
			close: () => {
				closed += 1;
				options.onClose();
			},
		};
	};
	return { open, opened, closedCount: () => closed };
}

/** The answer a confirmation drawn by `askToConfirm` hands its buttons. */
type Answer = (yes: boolean) => void;

function answerOf(content: ReactNode): Answer {
	if (!isValidElement(content)) throw new Error('no element');
	const props = content.props as { answer?: Answer };
	if (typeof props.answer !== 'function') throw new Error('no answer');
	return props.answer;
}

const Confirm = (_props: { answer: Answer }) => null;
const render = (answer: Answer) => <Confirm answer={answer} />;

describe('askToConfirm (M10 S1)', () => {
	it('opens the confirmation with its name and language, and answers yes when its primary choice is taken', async () => {
		const card = fakeCard();

		const answered = askToConfirm(card.open, { label: 'Confirm the purchase', lang: 'en' }, render);
		answerOf(card.opened[0]?.content)(true);

		expect(await answered).toBe(true);
		expect(card.opened[0]).toMatchObject({ label: 'Confirm the purchase', lang: 'en' });
		expect(card.closedCount()).toBe(1);
	});

	it('answers no when cancelled, and when the card is closed any other way (Escape, its close button)', async () => {
		const cancelled = fakeCard();
		const byCancel = askToConfirm(cancelled.open, { label: 'x', lang: 'en' }, render);
		answerOf(cancelled.opened[0]?.content)(false);
		expect(await byCancel).toBe(false);

		const escaped = fakeCard();
		const byEscape = askToConfirm(escaped.open, { label: 'x', lang: 'en' }, render);
		escaped.opened[0]?.onClose();
		expect(await byEscape).toBe(false);
	});

	it('answers once: a second click after the first answer changes nothing', async () => {
		const card = fakeCard();
		const answered = askToConfirm(card.open, { label: 'x', lang: 'en' }, render);
		const answer = answerOf(card.opened[0]?.content);

		answer(false);
		answer(true);

		expect(await answered).toBe(false);
		expect(card.closedCount()).toBe(1);
	});
});

describe('afterConfirming (M10 S1)', () => {
	it('buys only after the confirmation, once', async () => {
		const steps: string[] = [];

		const result = await afterConfirming(
			() => {
				steps.push('ask');
				return Promise.resolve(true);
			},
			() => {
				steps.push('buy');
				return Promise.resolve('bought');
			},
		);

		expect(result).toBe('bought');
		expect(steps).toEqual(['ask', 'buy']);
	});

	it('never buys when the confirmation is cancelled', async () => {
		let bought = 0;

		const result = await afterConfirming(
			() => Promise.resolve(false),
			() => {
				bought += 1;
				return Promise.resolve('bought');
			},
		);

		expect(result).toBeNull();
		expect(bought).toBe(0);
	});
});

describe('shopAfter: the shop once a purchase settles (M10 S1-S3)', () => {
	const COFFEE = aReward('r-coffee', 'Coffee out', 20);
	const BOOK_WEEK = { id: 'book-week', offer: 'A book of the week', price: 40, why: null, until: null };
	const row = (what: string, gold: number, offer: string | null = null) => ({ date: '2026-11-11', kind: 'purchase', what, gold, level: null, offer }) as const;
	const shop: ShopSnapshot = { status: { kind: 'ready' }, gold: 124, rewards: [COFFEE], purchases: [], movements: [], offers: [BOOK_WEEK], offersUnreadable: [] };

	it('shows the gold left, the purchase first, and takes a bought offer away', () => {
		const entry = row('A book of the week', -40, 'book-week');

		expect(shopAfter(shop, { kind: 'bought', item: { name: 'A book of the week', price: 40 }, gold: 84, entry })).toEqual({ ...shop, gold: 84, purchases: [entry], movements: [entry], offers: [] });
	});

	it('keeps the offers after buying a reward, and only the last five purchases', () => {
		const before = ['a', 'b', 'c', 'd', 'e'].map((what) => row(what, -1));
		const after = shopAfter({ ...shop, purchases: before }, { kind: 'bought', item: COFFEE, gold: 104, entry: row('Coffee out', -20) });

		expect(after.offers).toEqual([BOOK_WEEK]);
		expect(after.purchases?.map(({ what }) => what)).toEqual(['Coffee out', 'a', 'b', 'c', 'd']);
	});

	it('puts the purchase first among the movements too, and only the last twenty (M14 H3 S18)', () => {
		const before = Array.from({ length: 20 }, (_, index) => ({ date: '2026-11-10', kind: 'task', what: `Run ${index}`, gold: 2, level: null }) as const);
		const after = shopAfter({ ...shop, movements: before }, { kind: 'bought', item: COFFEE, gold: 104, entry: row('Coffee out', -20) });

		expect(after.movements).toHaveLength(20);
		expect(after.movements?.slice(0, 2).map(({ what }) => what)).toEqual(['Coffee out', 'Run 0']);
	});

	it('shows the gold a refusal read, and changes nothing after any other outcome', () => {
		expect(shopAfter(shop, { kind: 'too-dear', item: COFFEE, gold: 12 })).toEqual({ ...shop, gold: 12 });
		expect(shopAfter(shop, { kind: 'failed', item: COFFEE, status: { kind: 'offline' } })).toBe(shop);
		expect(shopAfter(shop, { kind: 'already-bought', item: { name: 'A book of the week', price: 40 } })).toBe(shop);
		expect(shopAfter(shop, { kind: 'gone', item: COFFEE })).toBe(shop);
	});

	it('shows a reward that was added last and takes a deleted one away (H3 S17)', () => {
		const film = aReward('r-film', 'A film', 4);

		expect(rewardsAfter(shop, { kind: 'added', reward: film }).rewards).toEqual([COFFEE, film]);
		expect(rewardsAfter(shop, { kind: 'added', reward: COFFEE }).rewards).toEqual([COFFEE]);
		expect(rewardsAfter(shop, { kind: 'deleted', reward: COFFEE }).rewards).toEqual([]);
		expect(rewardsAfter(shop, { kind: 'failed', status: { kind: 'offline' } })).toBe(shop);
	});
});
