import { describe, expect, it } from 'vitest';
import { rankOf } from '../../../src/domain/skill/standing';
import { skill } from './skillFixtures';

describe('rankOf', () => {
	const ranks = [0, 1, 2, 3, 4].map((index) => ({ name: `Rank ${index}`, description: `Description ${index}` }));

	it('returns the rank at the index', () => {
		expect(rankOf(skill({ ranks }), 2)).toEqual({ name: 'Rank 2', description: 'Description 2' });
	});

	it('returns null without an index, for a locked skill, or when the note has fewer ranks', () => {
		expect(rankOf(skill({ ranks }), null)).toBeNull();
		expect(rankOf(skill({ ranks: ranks.slice(0, 2) }), 4)).toBeNull();
		expect(rankOf(skill(), 0)).toBeNull();
	});
});
