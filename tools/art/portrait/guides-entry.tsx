// Harness of portrait/guides.cjs, bundled with the repository's esbuild and run in Node: the plaque's own portrait of
// each of the twelve stages, without objects, as the pose guides for the portrait paintings. Each page holds the real
// CharacterPortrait, 10 px per unit of the niche's 100 x 124 view box; the page's style hides the niche's frame, field
// and molding and lifts the arch's clip, so the guide is the bust alone on white. The hand guides (portrait-lantern-hand
// S2) hold the drawn raised hand with each object held up in it, in HAND_FRAME, 20 px per unit.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { STAGE_IDS } from '../../../src/domain/character/Stage';
import { HAND_FRAME, HoldingHand } from '../../../src/ui/atoms/avatar/BustBody';
import { SkillObject } from '../../../src/ui/atoms/avatar/SkillObject';
import { CharacterPortrait } from '../../../src/ui/atoms/Portrait';
import { SKILL_OBJECT_SPOTS } from '../../../src/ui/presenters/avatar';

/** The guide's size in pixels: 10 per unit of the niche's view box. */
export const GUIDE_PX = [1000, 1240] as const;

/** The hand guide's pixels per unit of HAND_FRAME. */
const HAND_PX = 20;

/** Writes <outDir>/pages/guide-<stage>.html and hand-<skill>.html, and returns the stage order, the held objects and the hand's frame. */
export function writeGuidePages(outDir: string, cssHref: string): { stages: readonly string[]; hands: readonly string[]; handFrame: readonly number[] } {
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
	const hands = Object.keys(SKILL_OBJECT_SPOTS).filter((id) => SKILL_OBJECT_SPOTS[id] === 'hand');
	const { x, y, width, height } = HAND_FRAME;
	for (const id of hands) {
		const hand = renderToStaticMarkup(
			<svg className="dromos-portrait-art" viewBox={`${x} ${y} ${width} ${height}`} width={width * HAND_PX} height={height * HAND_PX}>
				<g className="dromos-portrait-held">
					<HoldingHand>
						<SkillObject id={id} />
					</HoldingHand>
				</g>
			</svg>,
		);
		writeFileSync(
			join(pages, `hand-${id}.html`),
			`<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="${cssHref}"><style>${style}#guide{display:block;width:${width * HAND_PX}px;height:${height * HAND_PX}px}</style></head><body class="theme-light"><div class="dromos-root"><span id="guide" class="dromos-portrait is-character">${hand}</span></div></body></html>`,
		);
	}
	// Where the raised hand stands in the niche: the runner's portrait holding the first of them, measured by guides.cjs.
	const placed = renderToStaticMarkup(<CharacterPortrait avatar={{ stage: 'runner', objects: hands.slice(0, 1) }} />);
	writeFileSync(
		join(pages, 'hand-place.html'),
		`<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="${cssHref}"><style>${style}</style></head><body class="theme-light"><div class="dromos-root"><span id="guide" class="dromos-portrait is-character">${placed}</span></div></body></html>`,
	);
	return { stages: STAGE_IDS, hands, handFrame: [x, y, width, height] };
}
