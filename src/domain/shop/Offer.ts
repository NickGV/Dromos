/**
 * One of Esdras's offers (M10 S2, ADR-019): a row of `<Dromos folder>/Shop.md`, which only Esdras
 * writes. Each `id` is used once and never again, so each offer is bought once.
 */
export interface Offer {
	/** Lowercase letters, digits and hyphens, unique and never reused. */
	readonly id: string;
	/** What is offered. */
	readonly offer: string;
	/** Whole gold above 0. */
	readonly price: number;
	/** Why Esdras offers it, or `null` when he did not say. */
	readonly why: string | null;
	/** The last day it is offered, inclusive, as a local `YYYY-MM-DD`; `null` when it has none. */
	readonly until: string | null;
}

const OFFER_ID = /^[a-z0-9-]+$/;

/** Whether `id` can name an offer: lowercase letters, digits and hyphens only. */
export function isOfferId(id: string): boolean {
	return OFFER_ID.test(id);
}

/** The offers on sale on `today`: not among the `bought`, and with no last day or one not yet past. Expired and bought ones are only hidden. */
export function openOffers(offers: readonly Offer[], bought: ReadonlySet<string>, today: string): Offer[] {
	return offers.filter((offer) => !bought.has(offer.id) && (offer.until === null || offer.until >= today));
}
