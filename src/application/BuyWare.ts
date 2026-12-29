import { canAfford, type Offer, type PurseEntry, type Reward } from '../domain';
import { GameServerError, type Clock, type GameServer, type ServerPurchase } from '../ports';
import type { ServedGame } from './ServedGame';
import { statusForFailure, type FailedStatus } from './statusForFailure';

/** What the Shop sells: one of the user's rewards, as often as the gold pays for it, or an offer of Esdras's, once. */
export type Ware = { readonly kind: 'reward'; readonly reward: Reward } | { readonly kind: 'offer'; readonly offer: Offer };

/** What a purchase was for: a reward, or an offer of Esdras's (its offer as the name). */
export interface PurchasedItem {
	readonly name: string;
	readonly price: number;
}

/** What one purchase did (M10 S1, S2). Only `bought` spent gold. */
export type PurchaseOutcome =
	/** The server took the price: `gold` is what is left, and `entry` its row in the purse. */
	| { readonly kind: 'bought'; readonly item: PurchasedItem; readonly gold: number; readonly entry: PurseEntry }
	/** The gold does not pay for it; `gold` is the gold there is. */
	| { readonly kind: 'too-dear'; readonly item: PurchasedItem; readonly gold: number }
	/** The offer was bought before, here or on another device. */
	| { readonly kind: 'already-bought'; readonly item: PurchasedItem }
	/** The reward is not there any more. */
	| { readonly kind: 'gone'; readonly item: PurchasedItem }
	/** The server did not say that it was bought. Without an answer, only the purse can tell. */
	| { readonly kind: 'failed'; readonly item: PurchasedItem; readonly status: FailedStatus }
	/** Another purchase was under way: this one asked nothing. */
	| { readonly kind: 'busy' };

export interface BuyWareDeps {
	readonly server: Pick<GameServer, 'buy'>;
	readonly game: Pick<ServedGame, 'state' | 'changed'>;
	readonly clock: Clock;
}

/**
 * Buys a reward or an offer (H3 S11), once the screen has had the purchase confirmed. The gold belongs to the
 * server, which refuses what it cannot pay and an offer that was already bought; what is dearer than the gold
 * shown is refused without a request. One purchase runs at a time. Never rejects.
 */
export class BuyWare {
	private running = false;

	constructor(private readonly deps: BuyWareDeps) {}

	async execute(ware: Ware, gold: number): Promise<PurchaseOutcome> {
		if (this.running) return { kind: 'busy' };
		this.running = true;
		try {
			return await this.buy(ware, gold);
		} finally {
			this.running = false;
		}
	}

	private async buy(ware: Ware, gold: number): Promise<PurchaseOutcome> {
		const { server, game, clock } = this.deps;
		const item = itemOf(ware);
		if (!canAfford(gold, item.price)) return { kind: 'too-dear', item, gold };
		try {
			const { gold: moved, balance } = await server.buy(purchaseOf(ware));
			const entry: PurseEntry = { date: clock.today(), kind: 'purchase', what: item.name, gold: moved, level: null, offer: ware.kind === 'offer' ? ware.offer.id : null };
			return { kind: 'bought', item, gold: balance, entry };
		} catch (error) {
			return await this.refusal(error, item);
		} finally {
			// Bought, refused or without an answer, the game this device knows is not to be trusted.
			game.changed();
		}
	}

	private async refusal(error: unknown, item: PurchasedItem): Promise<PurchaseOutcome> {
		const { kind, reason } = error instanceof GameServerError ? error : { kind: null, reason: null };
		if (kind === 'not-found') return { kind: 'gone', item };
		if (kind === 'conflict' && reason === 'offer_already_bought') return { kind: 'already-bought', item };
		if (kind === 'conflict' && reason === 'not_enough_gold') {
			try {
				this.deps.game.changed();
				return { kind: 'too-dear', item, gold: (await this.deps.game.state()).gold };
			} catch (unanswered) {
				return { kind: 'failed', item, status: statusForFailure(unanswered) };
			}
		}
		return { kind: 'failed', item, status: statusForFailure(error) };
	}
}

function itemOf(ware: Ware): PurchasedItem {
	return ware.kind === 'reward' ? { name: ware.reward.name, price: ware.reward.price } : { name: ware.offer.offer, price: ware.offer.price };
}

function purchaseOf(ware: Ware): ServerPurchase {
	return ware.kind === 'reward' ? { rewardId: ware.reward.id } : { what: ware.offer.offer, price: ware.offer.price, offer: ware.offer.id };
}
