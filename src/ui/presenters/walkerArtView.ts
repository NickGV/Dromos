import type { WalkerArt } from '../../domain';
import { SKILL_OBJECT_SPOTS, type AvatarView } from './avatar';
import type { DayPeriod } from './dayPeriod';

/** The skills whose object can be painted (landscape-art S9): every skill that gives the figure one. */
export const PAINTED_OBJECT_IDS: readonly string[] = Object.keys(SKILL_OBJECT_SPOTS);

/** The walker, or the plaque's bust, as the user painted him: his stage's painting, and the painted objects among those he carries. */
export interface WalkerPaintingView {
	readonly src: string;
	/** By skill id; an object he carries without its painting is left out, and drawn. */
	readonly objects: Readonly<Record<string, string>>;
}

/**
 * The plaque's portrait as the user painted it: the walker's view, the light of its painted lantern, `null` without
 * its file, and the raised hands painted with what they hold, by skill id, among the objects he holds up.
 */
export interface BustPaintingView extends WalkerPaintingView {
	readonly lamp: string | null;
	readonly hands: Readonly<Record<string, string>>;
}

/**
 * The painted walker of the avatar's stage, or `null` for a stage without its painting, which keeps the
 * drawn walker with its drawn objects (S9's fallback, variant C over a painting).
 */
export function walkerArtView(art: WalkerArt, avatar: AvatarView): WalkerPaintingView | null {
	const src = art.stages[avatar.stage];
	return src === undefined ? null : { src, objects: carriedPaintings(art, avatar) };
}

/**
 * The plaque's portrait as the user painted it (painted-portrait S1, S2): the stage's portrait and the paintings
 * of the objects he carries, the same as the walker's, its lantern's light at night (portrait-lantern S1) and the
 * raised hand painted with each object he holds up (S2); `null` for a stage without its portrait, which keeps the
 * drawn bust with its drawn objects (S4).
 */
export function bustArtView(art: WalkerArt, avatar: AvatarView): BustPaintingView | null {
	const src = art.portraits[avatar.stage];
	if (src === undefined) return null;
	const hands: Record<string, string> = {};
	for (const id of avatar.objects) {
		const hand = SKILL_OBJECT_SPOTS[id] === 'hand' && Object.prototype.hasOwnProperty.call(art.hands, id) ? art.hands[id] : undefined;
		if (hand !== undefined) hands[id] = hand;
	}
	return { src, objects: carriedPaintings(art, avatar), lamp: art.lamps[avatar.stage] ?? null, hands };
}

/** The paintings of the objects the avatar carries, by skill id; an object without its painting is left out. */
function carriedPaintings(art: WalkerArt, avatar: AvatarView): Readonly<Record<string, string>> {
	const objects: Record<string, string> = {};
	for (const id of avatar.objects) {
		const painting = Object.prototype.hasOwnProperty.call(art.objects, id) ? art.objects[id] : undefined;
		if (painting !== undefined) objects[id] = painting;
	}
	return objects;
}

/**
 * How an hour's light is laid over the painted walker, as the pilot graded him offline: his saturation and
 * brightness, then a multiply by the light's colour (0-255) at `amount`, the rest of him as painted.
 */
export interface HourGrade {
	readonly color: readonly [number, number, number];
	readonly amount: number;
	readonly saturation: number;
	readonly brightness: number;
}

/** The light of each hour but the day's, in which he is shown as painted; the dark theme's is always the night's. */
export const HOUR_GRADES: Readonly<Record<Exclude<DayPeriod, 'day'>, HourGrade>> = {
	// A little pink and cool.
	dawn: { color: [255, 214, 222], amount: 0.55, saturation: 0.95, brightness: 1 },
	// Warm gold.
	dusk: { color: [255, 196, 140], amount: 0.6, saturation: 1.05, brightness: 0.98 },
	// Dim, cooler and less saturated.
	night: { color: [120, 138, 196], amount: 0.85, saturation: 0.7, brightness: 0.8 },
};

/** The luma weights of the grade's saturation, Pillow's (ITU-R 601). */
const LUMA = [0.299, 0.587, 0.114] as const;

/**
 * The grade folded into the 20 values of one `feColorMatrix` (sRGB): the saturation matrix, scaled by the
 * brightness, each row then by its channel's multiply, `1 - amount + amount * colour / 255`.
 */
export function gradeMatrix(grade: HourGrade): string {
	const rows = [0, 1, 2].map((row) => {
		const multiply = 1 - grade.amount + (grade.amount * grade.color[row]!) / 255;
		const cells = LUMA.map((weight, column) => multiply * grade.brightness * ((1 - grade.saturation) * weight + (row === column ? grade.saturation : 0)));
		return [...cells, 0, 0];
	});
	return [...rows.flat(), 0, 0, 0, 1, 0].map((value) => String(Number(value.toFixed(4)))).join(' ');
}
