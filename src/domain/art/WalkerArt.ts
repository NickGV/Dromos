import { STAGE_IDS, type StageId } from '../character/Stage';
import { artFileFinder, type ArtFile } from './SceneArt';

/**
 * The user's painting of the character: the walker on the road (landscape-art S9) and the plaque's portrait
 * (painted-portrait S1), one painting of each per stage, each portrait's lantern lit at night (portrait-lantern S1),
 * one painting per skill object, which both wear, and, for the portrait, the raised hand painted with the object it
 * holds up (S2), each the URL Obsidian serves it at. Only the paintings found are listed: a stage or an object without one is left
 * out, and the walker or the portrait draws it.
 */
export interface WalkerArt {
	/** The walker of each stage. */
	readonly stages: Readonly<Partial<Record<StageId, string>>>;
	/** The plaque's portrait of each stage. */
	readonly portraits: Readonly<Partial<Record<StageId, string>>>;
	/** The light of each portrait's painted lantern, in the portrait's box: `tools/art/portrait` finds the lantern on the painting. */
	readonly lamps: Readonly<Partial<Record<StageId, string>>>;
	/** The portrait's raised hand holding a skill's object, by skill id. */
	readonly hands: Readonly<Record<string, string>>;
	/** By skill id. */
	readonly objects: Readonly<Record<string, string>>;
}

/** No painted character: every stage, every portrait and every object is drawn. */
export const NO_WALKER_ART: WalkerArt = { stages: {}, portraits: {}, lamps: {}, hands: {}, objects: {} };

/**
 * The character's paintings among the files of the art folder: `walker-<stage>.<ext>`,
 * `portrait-<stage>.<ext>` and its lantern's light `portrait-<stage>-lamp.<ext>` for each of the twelve stages,
 * and `object-<skill>.<ext>` and the portrait's raised hand `portrait-hand-<skill>.<ext>` for each skill of
 * `objectIds`, found by the same rules as every painting (own-art S4): webp, then png, then jpg (or jpeg),
 * names in any case. Any other file is ignored.
 */
export function walkerArtFrom(files: readonly ArtFile[], objectIds: readonly string[]): WalkerArt {
	const find = artFileFinder(files);
	const stages: Partial<Record<StageId, string>> = {};
	const portraits: Partial<Record<StageId, string>> = {};
	const lamps: Partial<Record<StageId, string>> = {};
	for (const stage of STAGE_IDS) {
		const url = find(`walker-${stage}`);
		if (url !== null) stages[stage] = url;
		const portrait = find(`portrait-${stage}`);
		if (portrait !== null) portraits[stage] = portrait;
		const lamp = find(`portrait-${stage}-lamp`);
		if (lamp !== null) lamps[stage] = lamp;
	}
	const objects: Record<string, string> = {};
	const hands: Record<string, string> = {};
	for (const id of objectIds) {
		const url = find(`object-${id}`);
		if (url !== null) objects[id] = url;
		const hand = find(`portrait-hand-${id}`);
		if (hand !== null) hands[id] = hand;
	}
	return { stages, portraits, lamps, hands, objects };
}
