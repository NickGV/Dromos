/**
 * The XP table of `Dromos/Rules.md`: what a completed task is worth. The server applies it.
 * The numbers in the vault note win; these constants are the defaults.
 */
export type XpKind = 'todo' | 'daily';
export type Difficulty = 'trivial' | 'easy' | 'medium' | 'hard';

export interface XpTable {
	readonly todo: Readonly<Record<Difficulty, number>>;
	readonly daily: Readonly<Record<Difficulty, number>>;
	readonly streakBonus: { readonly every: number; readonly xp: number };
}

export const XP_TABLE: XpTable = {
	todo: { trivial: 5, easy: 10, medium: 15, hard: 25 },
	daily: { trivial: 3, easy: 5, medium: 8, hard: 12 },
	streakBonus: { every: 7, xp: 10 },
};
