import { DEFAULT_STAGE_RULES, type StageRules } from '../character/stageRules';
import { CHARACTER_CURVE, SKILL_CURVE, type CurveConfig } from './LevelCurve';
import { DEFAULT_GOLD_PER_LEVEL } from '../shop/Purse';
import { GOLD_RULES, type GoldRules } from './GoldRules';
import { RANK_LEVELS } from './Ranks';
import { XP_TABLE, type XpTable } from './XpRules';

/**
 * The numbers of `Dromos/Rules.md` (S16). The server plays by them, all but `stages`, which only the figure
 * uses: the XP and the gold price what is written from then on, and the curves and the rank levels recompute
 * every level.
 */
export interface GameRules {
	readonly xp: XpTable;
	readonly characterCurve: CurveConfig;
	readonly skillCurve: CurveConfig;
	/** The level each rank starts at, in order. */
	readonly rankLevels: readonly number[];
	/** The gold each new level pays, times the level reached (M10 S3, ADR-019): 10 unless the note says otherwise. */
	readonly goldPerLevel: number;
	/** The gold of tasks, streaks and habits. */
	readonly gold: GoldRules;
	/** What each stage of the character's figure asks (M11 S1): the table of S1 unless the note says otherwise. */
	readonly stages: StageRules;
}

export const DEFAULT_RULES: GameRules = { xp: XP_TABLE, characterCurve: CHARACTER_CURVE, skillCurve: SKILL_CURVE, rankLevels: RANK_LEVELS, goldPerLevel: DEFAULT_GOLD_PER_LEVEL, gold: GOLD_RULES, stages: DEFAULT_STAGE_RULES };
