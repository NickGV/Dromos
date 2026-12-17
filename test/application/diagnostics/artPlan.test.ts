import { describe, expect, it } from 'vitest';
import { planArtDecodes } from '../../../src/application/diagnostics/artPlan';
import type { PaintingShown } from '../../../src/ports';

const shown = (scene: string, theme: 'light' | 'dark', file: string): PaintingShown => ({ scene, theme, file, box: { width: 384, height: 200, ratio: 2 }, pixelsNeeded: 800 });

const files = [
	{ name: 'wall-light.png', url: 'u/wall-light.png' },
	{ name: 'wall-light.1080x340.webp', url: 'u/wall-light.1080x340.webp' },
	{ name: 'wall-light.1920x600.webp', url: 'u/wall-light.1920x600.webp' },
	{ name: 'wall-dark.png', url: 'u/wall-dark.png' },
	{ name: 'walker-young.webp', url: 'u/walker-young.webp' },
	{ name: 'intro.webm', url: 'u/intro.webm' },
	{ name: 'notes.txt', url: 'u/notes.txt' },
];

describe('planArtDecodes', () => {
	it('decodes only the files the scenes showed', () => {
		const plan = planArtDecodes([shown('wall', 'light', 'wall-light.1080x340.webp')], files);
		expect(plan.targets).toEqual([{ shown: shown('wall', 'light', 'wall-light.1080x340.webp'), url: 'u/wall-light.1080x340.webp' }]);
	});

	it('counts the other image files without decoding them, and ignores videos and other files', () => {
		const plan = planArtDecodes([shown('wall', 'light', 'wall-light.1080x340.webp')], files);
		expect(plan.notDecoded).toBe(4);
	});

	it('gives a shown file that is no longer in the folder no URL', () => {
		const plan = planArtDecodes([shown('wall', 'light', 'gone.webp')], files);
		expect(plan.targets[0]?.url).toBeNull();
		expect(plan.notDecoded).toBe(5);
	});

	it('plans nothing when no scene painted', () => {
		expect(planArtDecodes([], files)).toEqual({ targets: [], notDecoded: 5 });
	});
});
