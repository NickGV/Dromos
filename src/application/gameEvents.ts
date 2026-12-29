import { rankIndexFor, rankOf } from '../domain';
import type { ServerState } from '../ports';
import type { SkillEntry } from './GameState';

/**
 * Something worth a banner the next time the view opens (S10). A level's gold bonus (M10 S3) is
 * only told, as a toast: the ceremony is the level's.
 */
export type GameEvent =
	| { readonly kind: 'character-level'; readonly level: number }
	/** The server paid `gold` for reaching `level`. */
	| { readonly kind: 'level-bonus'; readonly level: number; readonly gold: number }
	| { readonly kind: 'skill-unlocked'; readonly skillId: string; readonly name: string }
	| {
			readonly kind: 'skill-level';
			readonly skillId: string;
			readonly name: string;
			readonly level: number;
			/** Name of the rank the skill holds now, or `null` when the note does not describe it. */
			readonly rank: string | null;
			readonly rankChanged: boolean;
	  };

/** The level of the character and of each skill, 0 while it is locked. */
export interface Levels {
	/** The curves they were counted with, in one text. */
	readonly curves: string;
	readonly character: number;
	readonly skills: Readonly<Record<string, number>>;
}

export function levelsOf({ character, skills, rules }: ServerState): Levels {
	return { curves: JSON.stringify([rules.characterCurve, rules.skillCurve]), character: character.level, skills: Object.fromEntries(skills.map(({ id, level }) => [id, level])) };
}

/**
 * What has risen since `before`, whoever caused it (H3 S8): the character first, then each skill in the order
 * given. An unlock is one event; a skill that was already unlocked reports a level-up, with its new rank and
 * whether the rank changed. A level that a changed curve may have moved is not celebrated.
 */
export function detectEvents(before: Levels, after: Levels, entries: readonly Pick<SkillEntry, 'skill'>[], rankLevels: readonly number[]): GameEvent[] {
	const events: GameEvent[] = [];
	const isSameCurve = after.curves === before.curves;
	if (isSameCurve && after.character > before.character) events.push({ kind: 'character-level', level: after.character });
	for (const { skill } of entries) {
		const [from, level] = [before.skills[skill.id] ?? 0, after.skills[skill.id] ?? 0];
		if (level <= from) continue;
		if (from === 0) {
			events.push({ kind: 'skill-unlocked', skillId: skill.id, name: skill.name });
			continue;
		}
		if (!isSameCurve) continue;
		const rank = rankIndexFor(level, rankLevels);
		events.push({ kind: 'skill-level', skillId: skill.id, name: skill.name, level, rank: rankOf(skill, rank)?.name ?? null, rankChanged: rank !== rankIndexFor(from, rankLevels) });
	}
	return events;
}
