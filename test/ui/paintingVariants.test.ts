import { describe, expect, it } from 'vitest';
import { chooseVariant, growBox, neededWidth, pixelsNeeded, type PaintingBox, type PaintingVariants } from '../../src/ui/presenters/paintingVariants';

const ORIGINAL = 'app://v/landscape-light.webp';
/** The landscape of the vault: 3712 x 1160, with the three variants the script writes. */
const landscape: PaintingVariants = {
	original: ORIGINAL,
	variants: [
		{ width: 1080, height: 338, url: 'app://v/landscape-light.1080x338.webp' },
		{ width: 1920, height: 600, url: 'app://v/landscape-light.1920x600.webp' },
		{ width: 2560, height: 800, url: 'app://v/landscape-light.2560x800.webp' },
	],
};
const box = (width: number, height: number, ratio = 1): PaintingBox => ({ width, height, ratio });

describe('pixelsNeeded: the width a painting needs under `background-size: cover` (perf S6)', () => {
	it('scales the painting to the box\'s width when the box is wider than the painting\'s shape', () => {
		expect(pixelsNeeded(box(1200, 200), 3.2)).toBe(1200);
	});

	it('scales it to the box\'s height times the aspect when the box is taller, as a phone\'s narrow landscape is', () => {
		// 3712 x 1160 in 384 x 200 CSS px at 2.81x: the height covers, so the painting is 640 CSS px wide, about 1800 device px.
		const needed = pixelsNeeded(box(384, 200, 2.81), 3712 / 1160);
		expect(needed).toBeGreaterThan(1798);
		expect(needed).toBeLessThan(1802);
	});

	it('multiplies by the pixel ratio', () => {
		expect(pixelsNeeded(box(1200, 300, 2), 3.2)).toBe(2400);
	});

	it('takes a missing or silly ratio as 1', () => {
		expect(pixelsNeeded(box(1000, 100, 0), 3)).toBe(1000);
		expect(pixelsNeeded(box(1000, 100, Number.NaN), 3)).toBe(1000);
	});
});

describe('chooseVariant: the smallest variant that covers the box, else the original (perf S6)', () => {
	it('takes the smallest variant whose width covers what the box needs', () => {
		expect(chooseVariant(landscape, box(500, 100))).toBe('app://v/landscape-light.1080x338.webp');
		expect(chooseVariant(landscape, box(1400, 300))).toBe('app://v/landscape-light.1920x600.webp');
		expect(chooseVariant(landscape, box(1200, 300, 2))).toBe('app://v/landscape-light.2560x800.webp');
	});

	it('covers a 384 x 200 phone box at 2.81x with the 3712 x 1160 painting by the 1920 variant, not the 1080 one', () => {
		expect(chooseVariant(landscape, box(384, 200, 2.81))).toBe('app://v/landscape-light.1920x600.webp');
	});

	it('takes a variant at least 85% as wide as the box needs, and the next one past that', () => {
		expect(chooseVariant(landscape, box(1080, 100))).toBe('app://v/landscape-light.1080x338.webp');
		expect(chooseVariant(landscape, box(1270, 100))).toBe('app://v/landscape-light.1080x338.webp');
		expect(chooseVariant(landscape, box(1272, 100))).toBe('app://v/landscape-light.1920x600.webp');
	});

	it('covers the phone\'s 870 x 300 landscape box at 2.81x, which needs about 2700 pixels, with the 2560 variant', () => {
		expect(chooseVariant(landscape, box(870, 300, 2.81))).toBe('app://v/landscape-light.2560x800.webp');
	});

	it('falls back to the original when no variant is wide enough', () => {
		expect(chooseVariant(landscape, box(1600, 500, 2))).toBe(ORIGINAL);
		expect(chooseVariant(landscape, box(3100, 100))).toBe(ORIGINAL);
	});

	it('gives the original to a painting without variants', () => {
		expect(chooseVariant({ original: ORIGINAL, variants: [] }, box(300, 100))).toBe(ORIGINAL);
	});

	it('takes the smallest variant for a box that has no size yet', () => {
		expect(chooseVariant(landscape, box(0, 0))).toBe('app://v/landscape-light.1080x338.webp');
	});

	it('takes the aspect from the variants\' names, so a square painting is covered by its height too', () => {
		const shelf: PaintingVariants = { original: 'app://v/shelf-dark.webp', variants: [{ width: 1080, height: 1080, url: 'app://v/shelf-dark.1080x1080.webp' }, { width: 1920, height: 1920, url: 'app://v/shelf-dark.1920x1920.webp' }] };
		expect(chooseVariant(shelf, box(300, 900, 2))).toBe('app://v/shelf-dark.1920x1920.webp');
		expect(chooseVariant(shelf, box(500, 300, 2))).toBe('app://v/shelf-dark.1080x1080.webp');
	});
});

describe('growBox: a box never shrinks while the scene is mounted (perf S6)', () => {
	it('starts from the first measure', () => {
		expect(growBox(null, box(300, 200, 2))).toEqual(box(300, 200, 2));
	});

	it('grows each side on its own and never shrinks one', () => {
		expect(growBox(box(300, 200, 2), box(500, 100, 1))).toEqual(box(500, 200, 2));
	});

	it('keeps the variant it chose for a bigger box when the box shrinks again', () => {
		const big = growBox(null, box(1200, 300, 2));
		const small = growBox(big, box(300, 100, 1));
		expect(chooseVariant(landscape, big)).toBe('app://v/landscape-light.2560x800.webp');
		expect(chooseVariant(landscape, small)).toBe('app://v/landscape-light.2560x800.webp');
	});

	it('moves up again when the box grows past what it had', () => {
		const first = growBox(null, box(500, 100));
		expect(chooseVariant(landscape, first)).toBe('app://v/landscape-light.1080x338.webp');
		expect(chooseVariant(landscape, growBox(first, box(1400, 300)))).toBe('app://v/landscape-light.1920x600.webp');
	});
});

describe('neededWidth: the width the box needs of a painting with variants (perf S8)', () => {
	it('is pixelsNeeded at the aspect of the variants, so the report and the choice agree', () => {
		expect(neededWidth(landscape, box(384, 200, 2.81))).toBe(pixelsNeeded(box(384, 200, 2.81), 1080 / 338));
	});

	it('is null for a painting without variants, which has no aspect to cover with', () => {
		expect(neededWidth({ original: ORIGINAL, variants: [] }, box(384, 200, 2))).toBeNull();
	});
});
