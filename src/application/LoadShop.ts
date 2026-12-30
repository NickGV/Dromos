import { lastMovements, lastPurchases, openOffers, type GoldMovement, type Offer, type PurseEntry, type Reward } from '../domain';
import type { Clock, OfferLoadResult, OfferRepository, RememberedGame, ServerPurse, ServerReward, ServerState, UnreadableNoteRow } from '../ports';
import type { ServedGame } from './ServedGame';
import { statusForFailure, type FailedStatus } from './statusForFailure';

/** Whether the shop can sell: only once the server has answered. `reading` is what this device remembers, until it does. */
export type ShopStatus = { readonly kind: 'ready' } | { readonly kind: 'reading' } | { readonly kind: 'not-configured' } | FailedStatus;

/** The shop as one read found it (M10 S1). Without an answer it holds what this device last knew, and sells nothing. */
export interface ShopSnapshot {
	readonly status: ShopStatus;
	/** `null` when this device has never known it. */
	readonly gold: number | null;
	/** The user's rewards; `null` when this device has never known them. */
	readonly rewards: readonly Reward[] | null;
	/** Esdras's open offers (M10 S2): not bought, not past their last day; read from the vault, so offline too. */
	readonly offers: readonly Offer[];
	/** The rows of `Shop.md` that could not be read. */
	readonly offersUnreadable: readonly UnreadableNoteRow[];
	/** The last purchases of the last year, newest first (M10 S4); `null` when this device has never known them. */
	readonly purchases: readonly PurseEntry[] | null;
	/** The last movements of the gold in the last year, of any kind, newest first (M14 H3 S18); `null` as the purchases. */
	readonly movements: readonly GoldMovement[] | null;
}

/** How many purchases the Shop lists. */
export const SHOP_PURCHASES = 5;
/** How many movements of the gold it lists: some days of play. */
export const SHOP_MOVEMENTS = 20;

export interface LoadShopDeps {
	readonly game: Pick<ServedGame, 'last' | 'state' | 'purse'>;
	/** Esdras's offers, `Shop.md` (M10 S2). */
	readonly offers: OfferRepository;
	/** Today's local date: an offer's last day is inclusive. */
	readonly clock: Clock;
	/** True when the address, the user and the key of the server are set. */
	readonly isConfigured: () => boolean;
}

/**
 * Reads the shop (H3 S11) when its screen opens and on Sync, never on a timer: the gold and the rewards from the
 * state of the game, the purchases and the offers already bought from the purse, and the offers from `Shop.md`, a
 * note that shows none when it cannot be read. Never rejects.
 */
export class LoadShop {
	constructor(private readonly deps: LoadShopDeps) {}

	/** `onRemembered` gets the shop this device remembers, before the server answers. */
	async execute(onRemembered: (shop: ShopSnapshot) => void = () => undefined): Promise<ShopSnapshot> {
		const { game, isConfigured } = this.deps;
		const last = game.last();
		const asking = isConfigured() ? Promise.all([game.state(), game.purse()]) : null;
		// Its failure is read below, once the note is.
		asking?.catch(() => undefined);
		const offers = await this.readOffers();
		if (asking === null) return this.remembered({ kind: 'not-configured' }, last, offers);
		onRemembered(this.remembered({ kind: 'reading' }, last, offers));
		try {
			const [state, purse] = await asking;
			return this.shopOf({ kind: 'ready' }, state, purse, offers);
		} catch (error) {
			// The server may have answered a part of it.
			return this.remembered(statusForFailure(error), game.last(), offers);
		}
	}

	private remembered(status: ShopStatus, last: RememberedGame | null, offers: OfferLoadResult): ShopSnapshot {
		return this.shopOf(status, last?.state ?? null, last?.purse ?? null, offers);
	}

	private shopOf(status: ShopStatus, state: ServerState | null, purse: ServerPurse | null, { offers, unreadable }: OfferLoadResult): ShopSnapshot {
		return {
			status,
			gold: state && state.gold,
			rewards: state && state.rewards.map(rewardOf),
			offers: openOffers(offers, new Set(purse?.offersBought), this.deps.clock.today()),
			offersUnreadable: unreadable,
			purchases: purse && lastPurchases(purchasesOf(purse), SHOP_PURCHASES),
			movements: purse && lastMovements(movementsOf(purse), SHOP_MOVEMENTS),
		};
	}

	private async readOffers(): Promise<OfferLoadResult> {
		try {
			return await this.deps.offers.load();
		} catch {
			return { offers: [], unreadable: [] };
		}
	}
}

/** A reward of the server as the Shop shows it. */
export function rewardOf({ id, name, notes, price }: ServerReward): Reward {
	return { id, name, notes: notes === '' ? null : notes, price };
}

function purchasesOf(purse: ServerPurse): PurseEntry[] {
	return purse.entries.flatMap(({ day, kind, what, gold, offer }) => (kind === 'purchase' ? [{ date: day, kind, what, gold, level: null, offer }] : []));
}

function movementsOf(purse: ServerPurse): GoldMovement[] {
	return purse.entries.map(({ day, kind, what, gold, level }) => ({ date: day, kind, what, gold, level }));
}
