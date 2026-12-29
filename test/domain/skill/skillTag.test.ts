import { describe, expect, it } from 'vitest';
import { skillTag } from '../../../src/domain/skill/Skill';

describe('skill tags: skill/<id> (S14)', () => {
	it('builds the tag of a skill', () => {
		expect(skillTag('lector')).toBe('skill/lector');
	});
});
