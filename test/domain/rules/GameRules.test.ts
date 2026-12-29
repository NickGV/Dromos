import { describe, expect, it } from 'vitest';
import { DEFAULT_STAGE_RULES } from '../../../src/domain/character/stageRules';
import { DEFAULT_RULES } from '../../../src/domain/rules/GameRules';

describe('DEFAULT_RULES: what rules the game with no Rules.md (S16)', () => {
	it('are the values of 04-Game-Design', () => {
		expect(DEFAULT_RULES).toMatchObject({
			xp: { todo: { trivial: 5, easy: 10, medium: 15, hard: 25 }, daily: { trivial: 3, easy: 5, medium: 8, hard: 12 }, streakBonus: { every: 7, xp: 10 } },
			characterCurve: { base: 100, exponent: 1.5 },
			skillCurve: { base: 100, exponent: 1.3 },
			rankLevels: [1, 5, 10, 15, 20],
			goldPerLevel: 10,
			stages: DEFAULT_STAGE_RULES,
		});
	});
});
