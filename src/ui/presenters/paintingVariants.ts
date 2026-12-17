import type { PaintingVariant } from '../../domain';

/** One painting and its smaller variants (perf S6), smallest first; `original` is what shows when none is wide enough. */
export interface PaintingVariants {
	readonly original: string;
	readonly variants: readonly PaintingVariant[];
}

/** What a painting's box measures: its size in CSS pixels and the screen's device pixel ratio. */
export interface PaintingBox {
	readonly width: number;
	readonly height: number;
	readonly ratio: number;
}

/**
 * The width in device pixels a painting needs to cover `box` (perf S6). A scene paints with
 * `background-size: cover`, so the painting is scaled until it covers both sides: to the box's width, or
 * to its height times the painting's aspect (width over height) when that is wider, which a phone's
 * narrow, tall-enough landscape is. A 3712 x 1160 painting in a 384 x 200 box at 2.81x is 640 CSS pixels
 * wide, about 1800 device pixels, not the 1079 the box's own width would suggest.
 */
export function pixelsNeeded(box: PaintingBox, aspect: number): number {
	const ratio = Number.isFinite(box.ratio) && box.ratio > 0 ? box.ratio : 1;
	return Math.max(box.width, box.height * aspect) * ratio;
}

/**
 * How much narrower than the box needs a variant may be. At the pixel ratios that need the large variants
 * (2x and more) a 15% upscale cannot be seen, and it keeps a phone's landscape box, which needs about
 * 2700 pixels, on the 2560 variant instead of the 17 MB original.
 */
export const VARIANT_TOLERANCE = 0.85;

/**
 * The file to paint `box` with: the smallest variant at least `VARIANT_TOLERANCE` as wide as the box needs,
 * else the original. The aspect comes from the variants' names, which keep the painting's shape; a painting
 * without variants is its original. A box with no size yet needs nothing, so it takes the smallest variant.
 */
export function chooseVariant(painting: PaintingVariants, box: PaintingBox): string {
	const [smallest] = painting.variants;
	if (smallest === undefined) return painting.original;
	const needed = Math.round(pixelsNeeded(box, smallest.width / smallest.height) * VARIANT_TOLERANCE);
	return painting.variants.find((variant) => variant.width >= needed)?.url ?? painting.original;
}

/**
 * The box a scene has painted for, after it measured `next` (perf S6): no side ever gets smaller, so a
 * resize that shrinks the scene, or a screen of a lower ratio, never takes a larger painting back for a
 * blurrier one. What a box needs grows with every side, so the variant chosen for it never goes down.
 */
export function growBox(previous: PaintingBox | null, next: PaintingBox): PaintingBox {
	if (previous === null) return next;
	return { width: Math.max(previous.width, next.width), height: Math.max(previous.height, next.height), ratio: Math.max(previous.ratio, next.ratio) };
}
