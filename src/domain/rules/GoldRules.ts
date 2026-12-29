import type { Difficulty } from './XpRules';

/** The gold the game pays and takes (M14): the `gold` section of `Rules.md`. The server applies it; Dromos sends it there. */
export interface GoldRules {
	readonly todo: Readonly<Record<Difficulty, number>>;
	readonly daily: Readonly<Record<Difficulty, number>>;
	readonly streakBonus: number;
	readonly habit: { readonly up: number; readonly down: number };
}

/** The amounts the user decided (M14), whole numbers. */
export const GOLD_RULES: GoldRules = {
	todo: { trivial: 1, easy: 2, medium: 3, hard: 5 },
	daily: { trivial: 1, easy: 1, medium: 2, hard: 3 },
	streakBonus: 5,
	habit: { up: 1, down: 5 },
};
