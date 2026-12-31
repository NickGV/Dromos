import { STAT_IDS } from '../../domain';
import type { CharacterProjection, SkillProjection } from '../../ports';
import { asRecord } from './frontmatterFields';

/** Writes the projection into the frontmatter of `Character.md`. Meant for the callback of `processFrontMatter`. */
export function applyCharacterProjection(frontmatter: Record<string, unknown>, projection: CharacterProjection): void {
	const stats = asRecord(frontmatter.stats);
	for (const id of STAT_IDS) stats[id] = projection.stats[id];
	frontmatter.level = projection.level;
	frontmatter.total_xp = projection.totalXp;
	frontmatter.xp_to_next = projection.xpToNext;
	frontmatter.stats = stats;
	// The day the game began is written once: the server only knows the first day something was done.
	frontmatter.game_start = frontmatter.game_start ?? projection.gameStart;
	if (projection.lastSync !== null) frontmatter.last_sync = projection.lastSync;
	frontmatter.updated_by = 'dromos';
}

/**
 * True when the note disagrees with the projection. `last_sync` and `updated_by`
 * are left out on purpose: a new day alone must not rewrite the note.
 */
export function characterProjectionChanged(frontmatter: unknown, projection: CharacterProjection): boolean {
	const fields = asRecord(frontmatter);
	const stats = asRecord(fields.stats);
	return (
		fields.level !== projection.level ||
		fields.total_xp !== projection.totalXp ||
		fields.xp_to_next !== projection.xpToNext ||
		((fields.game_start ?? null) === null && projection.gameStart !== null) ||
		STAT_IDS.some((id) => stats[id] !== projection.stats[id])
	);
}

export function applySkillProjection(frontmatter: Record<string, unknown>, projection: SkillProjection): void {
	frontmatter.unlocked = projection.unlocked;
	frontmatter.unlocked_on = projection.unlockedOn;
	frontmatter.level = projection.level;
	frontmatter.xp = projection.xp;
	frontmatter.xp_to_next = projection.xpToNext;
}

export function skillProjectionChanged(frontmatter: unknown, projection: SkillProjection): boolean {
	const fields = asRecord(frontmatter);
	return (
		fields.unlocked !== projection.unlocked ||
		(fields.unlocked_on ?? null) !== projection.unlockedOn ||
		fields.level !== projection.level ||
		fields.xp !== projection.xp ||
		(fields.xp_to_next ?? null) !== projection.xpToNext
	);
}

/** True when the note holds more XP or more of a stat than `projection`, and it is not what the last copy left, with the XP `written`: it is a progress the server does not have. */
export function isCharacterAhead(frontmatter: unknown, { totalXp, stats }: CharacterProjection, written: number | null): boolean {
	const fields = asRecord(frontmatter);
	const noted = asRecord(fields.stats);
	return isXpAhead(fields.total_xp, totalXp, written) || (numberIn(fields.total_xp) !== written && STAT_IDS.some((id) => (numberIn(noted[id]) ?? 0) > stats[id]));
}

/** The same for a skill. An unlock is for ever, so a note that has it is ahead of a skill still locked. */
export function isSkillAhead(frontmatter: unknown, { unlocked, xp }: SkillProjection, written: number | null): boolean {
	const fields = asRecord(frontmatter);
	return (fields.unlocked === true && !unlocked) || isXpAhead(fields.xp, xp, written);
}

function isXpAhead(noted: unknown, xp: number, written: number | null): boolean {
	const held = numberIn(noted);
	return held !== null && held > xp && held !== written;
}

function numberIn(value: unknown): number | null {
	const number = typeof value === 'string' ? Number(value) : value;
	return typeof number === 'number' && !Number.isNaN(number) ? number : null;
}
