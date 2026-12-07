// Harness of portrait/guides.cjs, bundled with the repository's esbuild and run in Node: the plaque's own portrait of
// each of the twelve stages, without objects, as the pose guides for the portrait paintings. Each page holds the real
// CharacterPortrait, 10 px per unit of the niche's 100 x 124 view box; the page's style hides the niche's frame, field
// and molding and lifts the arch's clip, so the guide is the bust alone on white.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { STAGE_IDS } from '../../../src/domain/character/Stage';
import { CharacterPortrait } from '../../../src/ui/atoms/Portrait';

/** The guide's size in pixels: 10 per unit of the niche's view box. */
export const GUIDE_PX = [1000, 1240] as const;

/** Writes <outDir>/pages/guide-<stage>.html and returns the stage order. */
export function writeGuidePages(outDir: string, cssHref: string): { stages: readonly string[] } {
	const pages = join(outDir, 'pages');
	mkdirSync(pages, { recursive: true });
	const style = [
		'html,body{margin:0;background:#fff}',
		'*{animation:none!important;transition:none!important}',
		'.dromos-root{background:#fff!important;padding:0!important}',
		'.dromos-portrait-frame,.dromos-portrait-field,.dromos-portrait-molding{display:none}',
		'.dromos-portrait-art g[clip-path]{clip-path:none}',
		`#guide{width:${GUIDE_PX[0]}px;height:${GUIDE_PX[1]}px}`,
	].join('');
	for (const stage of STAGE_IDS) {
		const portrait = renderToStaticMarkup(<CharacterPortrait avatar={{ stage, objects: [] }} />);
		writeFileSync(
			join(pages, `guide-${stage}.html`),
			`<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="${cssHref}"><style>${style}</style></head><body class="theme-light"><div class="dromos-root"><span id="guide" class="dromos-portrait is-character">${portrait}</span></div></body></html>`,
		);
	}
	return { stages: STAGE_IDS };
}
