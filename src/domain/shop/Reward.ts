/** One of the user's own rewards (M10 S1): what they let themselves buy with their gold. */
export interface Reward {
	/** The id the server knows it by. */
	readonly id: string;
	readonly name: string;
	/** Its notes, or `null` when it has none. */
	readonly notes: string | null;
	/** Whole gold above 0. */
	readonly price: number;
}

/** Whether `gold` pays for `price`: the server refuses what costs more than the gold there is. */
export function canAfford(gold: number, price: number): boolean {
	return gold >= price;
}

/** The gold as Dromos shows it (M10 S1): a whole number, the fraction dropped. */
export function wholeGold(gold: number): number {
	return Math.floor(gold);
}

/** The whole gold `gold` lacks to pay `price`: at least 1 for a price it cannot pay, else 0. */
export function goldShort(gold: number, price: number): number {
	return canAfford(gold, price) ? 0 : Math.max(1, Math.ceil(price - gold));
}
