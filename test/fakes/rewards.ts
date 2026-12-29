import type { Reward } from '../../src/domain';

/** One of the user's rewards, without notes; override any field. */
export function aReward(id: string, name: string, price: number, overrides: Partial<Reward> = {}): Reward {
	return { id, name, notes: null, price, ...overrides };
}
