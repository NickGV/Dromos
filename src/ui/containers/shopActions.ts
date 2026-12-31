import type { ReactNode } from 'react';
import { SHOP_MOVEMENTS, SHOP_PURCHASES, type PurchaseOutcome, type RewardOutcome, type ShopSnapshot } from '../../application';
import type { CardModal, CardModalOptions } from './LibraryPanel';

/** Opens a card over the workspace (an Obsidian `Modal`, built in `src/adapters`). */
export type OpenCard = (options: CardModalOptions) => CardModal;

/**
 * Opens a confirmation in a card and answers whether it was confirmed (M10 S1). `render` draws it
 * with `answer`, which its buttons call; the first answer closes the card and counts, later ones
 * change nothing. Closing the card any other way (Escape, its close button, the screen leaving
 * through `onOpen`'s handle) answers no.
 */
export function askToConfirm(open: OpenCard, options: { readonly label: string; readonly lang: string; readonly className?: string }, render: (answer: (yes: boolean) => void) => ReactNode, onOpen?: (card: CardModal) => void): Promise<boolean> {
	return new Promise((resolve) => {
		let settled = false;
		let card: CardModal | null = null;
		const settle = (yes: boolean): boolean => {
			if (settled) return false;
			settled = true;
			resolve(yes);
			return true;
		};
		const answer = (yes: boolean): void => {
			if (settle(yes)) card?.close();
		};
		card = open({ ...options, content: render(answer), onClose: () => void settle(false) });
		onOpen?.(card);
	});
}

/** Runs `act` only when `ask` answers yes, and answers with what came of it; `null` when it was not confirmed. */
export async function afterConfirming<T>(ask: () => Promise<boolean>, act: () => Promise<T>): Promise<T | null> {
	if (!(await ask())) return null;
	return act();
}

/**
 * The shop once a purchase settled (M10 S1-S3), until it is read again: the gold left, the purchase first among
 * the last ones and the movements of the gold, and a bought offer taken off sale; or the gold that did not pay. Any other outcome changes nothing.
 */
export function shopAfter(shop: ShopSnapshot, outcome: PurchaseOutcome): ShopSnapshot {
	switch (outcome.kind) {
		case 'bought': {
			const { entry, gold } = outcome;
			return {
				...shop,
				gold,
				purchases: [entry, ...(shop.purchases ?? [])].slice(0, SHOP_PURCHASES),
				movements: [entry, ...(shop.movements ?? [])].slice(0, SHOP_MOVEMENTS),
				offers: shop.offers.filter(({ id }) => id !== entry.offer),
			};
		}
		case 'too-dear':
			return { ...shop, gold: outcome.gold };
		default:
			return shop;
	}
}

/** The shop once a reward was added or deleted (H3 S17), until it is read again. */
export function rewardsAfter(shop: ShopSnapshot, outcome: RewardOutcome): ShopSnapshot {
	if (outcome.kind === 'failed') return shop;
	const others = (shop.rewards ?? []).filter(({ id }) => id !== outcome.reward.id);
	return { ...shop, rewards: outcome.kind === 'added' ? [...others, outcome.reward] : others };
}
