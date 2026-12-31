import { DEFAULT_RULES, LevelCurve, rankIndexFor, type SkillStanding } from '../../../src/domain';

/** The standing the server gives a skill with this XP under the default rules. */
export function standingAt(xp: number): SkillStanding {
	const { level, xpIntoLevel, xpToNext } = new LevelCurve(DEFAULT_RULES.skillCurve).progressFor(xp);
	return { level, xpIntoLevel, xpToNext, rankIndex: rankIndexFor(level, DEFAULT_RULES.rankLevels) };
}

/** The standing of a skill that is not earned yet. */
export const LOCKED: SkillStanding = { level: 0, xpIntoLevel: 0, xpToNext: null, rankIndex: null };
