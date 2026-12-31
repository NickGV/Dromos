import { describe, expect, it } from 'vitest';
import { isOfferId, openOffers, type Offer } from '../../../src/domain';

const offer = (id: string, until: string | null = null): Offer => ({ id, offer: `Offer ${id}`, price: 30, why: null, until });

describe('Esdras offers (M10 S2)', () => {
	it('names an offer id with lowercase letters, digits and hyphens only', () => {
		expect(['book-week', 'a1', '2026-walk'].every(isOfferId)).toBe(true);
		expect(['Book', 'book_week', 'book week', '', 'café'].some(isOfferId)).toBe(false);
	});

	it('shows the offers not bought whose last day is today or later, or that have none, in order', () => {
		const offers = [offer('gone', '2026-11-10'), offer('today', '2026-11-11'), offer('later', '2026-12-01'), offer('always'), offer('done', '2026-12-01')];

		expect(openOffers(offers, new Set(['done', 'other']), '2026-11-11').map((entry) => entry.id)).toEqual(['today', 'later', 'always']);
	});
});
