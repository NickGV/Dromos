import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { StageStanding } from '../../../src/application';
import { countedEvidence, DEFAULT_STAGE_RULES, LATER_STAGE_IDS, NO_WALKER_ART, STAGE_IDS, stageFor, stageProgress, type WalkerArt } from '../../../src/domain';
import { createTranslator } from '../../../src/i18n';
import { CharacterPortrait, PORTRAIT_FRAME, ScribePortrait } from '../../../src/ui/atoms/Portrait';
import { bustAnchor } from '../../../src/ui/atoms/avatar/anchors';
import { HAND_FRAME } from '../../../src/ui/atoms/avatar/BustBody';
import { STAGE_LOOKS } from '../../../src/ui/atoms/avatar/looks';
import { OBJECT_FRAME } from '../../../src/ui/atoms/avatar/SkillObject';
import { CharacterCard } from '../../../src/ui/organisms/CharacterCard';
import { StageCard } from '../../../src/ui/organisms/StageCard';
import type { AvatarView } from '../../../src/ui/presenters/avatar';
import { characterCardView } from '../../../src/ui/presenters/characterCardView';
import { stageCardView } from '../../../src/ui/presenters/stageCardView';
import { bustArtView, gradeMatrix, HOUR_GRADES } from '../../../src/ui/presenters/walkerArtView';

const css = readFileSync(new URL('../../../styles.css', import.meta.url), 'utf8');

const art: WalkerArt = {
	stages: { runner: 'app://v/walker-runner.webp' },
	portraits: { runner: 'app://v/portrait-runner.webp', traveller: 'app://v/portrait-traveller.webp', sage: 'app://v/portrait-sage.webp' },
	lamps: { runner: 'app://v/portrait-runner-lamp.webp', mentor: 'app://v/portrait-mentor-lamp.webp' },
	hands: { cronista: 'app://v/portrait-hand-cronista.webp', atleta: 'app://v/portrait-hand-atleta.webp' },
	objects: { centinela: 'app://v/object-centinela.webp', maestro: 'app://v/object-maestro.webp', atleta: 'app://v/object-atleta.webp', exegeta: 'app://v/object-exegeta.webp' },
};
const RUNNER: AvatarView = { stage: 'runner', objects: [] };
/** The shield on his back, the scroll case under the strap (unpainted), the key at his neck. */
const RUNNER_WITH_THREE: AvatarView = { stage: 'runner', objects: ['centinela', 'lector', 'maestro'] };
/** The two objects held up in his hand: the wax tablet, whose raised hand is painted, and the scroll of the Law, painted alone. */
const RUNNER_HOLDING: AvatarView = { stage: 'runner', objects: ['cronista', 'exegeta'] };
const PLACE = 'translate(-10 10) scale(1.2)';

const portrait = (avatar: AvatarView, painting = bustArtView(art, avatar)): string => renderToStaticMarkup(<CharacterPortrait avatar={avatar} painting={painting} />);
const frame = ({ x, y, width, height }: { x: number; y: number; width: number; height: number }): string => `x="${x}" y="${y}" width="${width}" height="${height}"`;
/** The painted figure's markup, between the objects under it and those over it. */
const figure = (src: string): string => `<image class="dromos-portrait-figure" href="${src}" ${frame(PORTRAIT_FRAME)}></image>`;
/** The painted lantern's light, over the portrait (portrait-lantern S1). */
const lamp = (src: string): string => `<image class="dromos-portrait-lamp" href="${src}" ${frame(PORTRAIT_FRAME)}></image>`;
const painted = (id: string, src: string): string => `<image class="dromos-avatar-painted is-${id}" href="${src}" ${frame(OBJECT_FRAME)}></image>`;

describe('bustArtView: the painted portrait of the avatar\'s stage (painted-portrait S1, S2)', () => {
	it('gives the stage\'s portrait and the paintings of the objects the avatar carries, and leaves the others drawn', () => {
		expect(bustArtView(art, RUNNER_WITH_THREE)).toEqual({
			src: 'app://v/portrait-runner.webp',
			objects: { centinela: 'app://v/object-centinela.webp', maestro: 'app://v/object-maestro.webp' },
			lamp: 'app://v/portrait-runner-lamp.webp',
			hands: {},
		});
		expect(bustArtView(art, { stage: 'sage', objects: [] })).toEqual({ src: 'app://v/portrait-sage.webp', objects: {}, lamp: null, hands: {} });
		expect(bustArtView(art, RUNNER_HOLDING)).toEqual({
			src: 'app://v/portrait-runner.webp',
			objects: { exegeta: 'app://v/object-exegeta.webp' },
			lamp: 'app://v/portrait-runner-lamp.webp',
			hands: { cronista: 'app://v/portrait-hand-cronista.webp' },
		});
		expect(bustArtView(art, { stage: 'runner', objects: ['atleta'] })?.hands).toEqual({});
	});

	it('gives nothing for a stage without its portrait, whose bust stays drawn, even with the walker painted (S4)', () => {
		expect(bustArtView(art, { stage: 'mentor', objects: ['centinela'] })).toBeNull();
		expect(bustArtView({ ...art, portraits: {} }, RUNNER)).toBeNull();
		expect(bustArtView({ ...art, portraits: {} }, RUNNER)).toBeNull();
		expect(bustArtView(NO_WALKER_ART, RUNNER)).toBeNull();
	});
});

describe('The painted portrait in the niche (painted-portrait S1-S4)', () => {
	it('paints a painted stage as its portrait in the niche\'s own box, over the niche\'s field and under the arch\'s clip, without the drawn bust', () => {
		const html = portrait(RUNNER);
		const clip = /<clipPath id="([\w-]+)">/.exec(html)?.[1] ?? '';

		expect(PORTRAIT_FRAME).toEqual({ x: 0, y: 0, width: 100, height: 124 });
		expect(html).toMatch(/^<svg class="dromos-portrait-art is-niche is-character has-painted-figure" viewBox="0 0 100 124"/);
		expect(html).toContain(
			`<path class="dromos-portrait-field" d="M7 124V50C7 26 26.2 7 50 7S93 26 93 50V124Z"></path><g clip-path="url(#${clip})"><g transform="${PLACE}"></g>${figure('app://v/portrait-runner.webp')}${lamp('app://v/portrait-runner-lamp.webp')}<g transform="${PLACE}"></g></g><path class="dromos-portrait-molding"`,
		);
		expect(html).not.toContain('dromos-portrait-stage');
	});

	it('lays the painted objects at the bust\'s own anchors, the one on his back under the portrait and the others over it, and draws an object without its painting', () => {
		const html = portrait(RUNNER_WITH_THREE);
		const look = STAGE_LOOKS.runner;
		const [under = '', over = ''] = html.split(figure('app://v/portrait-runner.webp'));

		expect(under).toContain(`<g transform="${PLACE}"><g transform="${bustAnchor(look, 'back')}">${painted('centinela', 'app://v/object-centinela.webp')}</g></g>`);
		expect(over).toContain(`<g transform="${bustAnchor(look, 'satchel')}"><g class="dromos-avatar-thing is-lector">`);
		expect(over).toContain(`<g transform="${bustAnchor(look, 'neck')}">${painted('maestro', 'app://v/object-maestro.webp')}</g>`);
		expect(over).not.toContain('centinela');
		expect(under).not.toMatch(/lector|maestro/);
	});

	it('lays the lantern\'s light right over the portrait, under the objects over it, and none for a portrait without its light (portrait-lantern S1)', () => {
		const lit = portrait(RUNNER_WITH_THREE);
		const unlit = portrait({ stage: 'traveller', objects: ['maestro'] });

		expect(lit).toContain(`${figure('app://v/portrait-runner.webp')}${lamp('app://v/portrait-runner-lamp.webp')}<g transform="${PLACE}"><g transform="${bustAnchor(STAGE_LOOKS.runner, 'satchel')}">`);
		expect(lit.split('dromos-portrait-lamp')).toHaveLength(2);
		expect(unlit).toContain(`${figure('app://v/portrait-traveller.webp')}<g transform="${PLACE}">`);
		expect(unlit).not.toContain('dromos-portrait-lamp');
	});

	it('paints a held object with the hand that holds it where its raised hand is painted, in the hand\'s frame at the hand\'s spot, and keeps the drawn hand for the other (portrait-lantern-hand S2)', () => {
		const html = portrait(RUNNER_HOLDING);
		const hand = `<g transform="${bustAnchor(STAGE_LOOKS.runner, 'hand')}">`;
		const [, cronista = '', exegeta = ''] = html.split(hand);

		expect(cronista).toMatch(new RegExp(`^<image class="dromos-portrait-hand is-cronista" href="app://v/portrait-hand-cronista.webp" ${frame(HAND_FRAME)}></image></g>`));
		expect(html).not.toMatch(/dromos-avatar-thing is-cronista|dromos-avatar-painted is-cronista/);
		expect(exegeta).toMatch(/^<g transform="translate\(-2.6 3.4\)"><path class="dromos-portrait-himation"/);
		expect(exegeta).toContain(painted('exegeta', 'app://v/object-exegeta.webp'));
		expect(html.split('dromos-portrait-himation')).toHaveLength(2);
	});

	it('keeps the drawn bust\'s held objects drawn, hands painted or not, without the portrait (S4)', () => {
		const drawn = renderToStaticMarkup(<CharacterPortrait avatar={RUNNER_HOLDING} />);

		expect(portrait({ ...RUNNER_HOLDING, stage: 'mentor' })).toBe(renderToStaticMarkup(<CharacterPortrait avatar={{ ...RUNNER_HOLDING, stage: 'mentor' }} />));
		expect(drawn).toContain('dromos-avatar-thing is-cronista');
		expect(drawn).not.toContain('<image');
	});

	it('takes the night\'s light in the dark theme from one colour-matrix filter in the niche\'s own defs, its url handed to the stylesheet (S3)', () => {
		const html = portrait(RUNNER);
		const clip = /<clipPath id="([\w-]+)">/.exec(html)?.[1] ?? '';

		expect(html).toContain(`style="--dromos-portrait-night:url(#${clip}-night)"`);
		expect(html).toContain(`<filter id="${clip}-night" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="${gradeMatrix(HOUR_GRADES.night)}"></feColorMatrix></filter>`);
	});

	it('leaves the portrait\'s markup unchanged without the portrait\'s paintings, at every stage (S4)', () => {
		for (const stage of STAGE_IDS) {
			const avatar: AvatarView = { stage, objects: ['centinela', 'lector', 'maestro'] };
			const drawn = renderToStaticMarkup(<CharacterPortrait avatar={avatar} />);

			expect(portrait(avatar, null), stage).toBe(drawn);
			expect(drawn, stage).toMatch(/^<svg class="dromos-portrait-art is-niche is-character" viewBox="0 0 100 124" aria-hidden="true" focusable="false">/);
			expect(drawn, stage).toContain(`<g class="dromos-portrait-stage is-${stage}">`);
			expect(drawn, stage).not.toMatch(/<image|<filter|has-painted-figure|--dromos-portrait-night/);
		}
	});

	it('leaves Esdras\'s portrait as it was, painted or drawn', () => {
		const scribe = renderToStaticMarkup(<ScribePortrait painting={{ light: 'app://v/esdras-light.webp', dark: null }} />);

		expect(scribe).toMatch(/^<svg class="dromos-portrait-art is-niche is-scribe" viewBox="0 0 100 124" aria-hidden="true" focusable="false"><defs><clipPath id="[\w-]+"><path d="[^"]+"><\/path><\/clipPath><\/defs>/);
		expect(scribe).toContain('<image class="dromos-portrait-painting is-light" href="app://v/esdras-light.webp" width="100" height="124" preserveAspectRatio="xMidYMid slice"></image></g>');
		expect(scribe).not.toMatch(/<filter|has-painted-figure|dromos-portrait-figure/);
	});
});

/** Every style rule of the stylesheet as selector and body, comments dropped. */
const rules = (): { selector: string; body: string }[] =>
	[...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((match) => ({ selector: (match[1] ?? '').trim(), body: match[2] ?? '' }));

describe('The painted portrait in the stylesheet (painted-portrait S3)', () => {
	it('grades the painted portrait and its painted objects with the night\'s filter in the dark theme only, as the painted walker\'s, but not the lantern\'s light', () => {
		const graded = rules().filter(({ selector, body }) => /has-painted-figure|dromos-portrait-lamp/.test(selector) && /(^|[\s;])filter\s*:/.test(body));

		expect(graded.map(({ selector, body }) => [selector, /(?:^|[\s;])filter\s*:\s*([^;]+)/.exec(body)?.[1]?.trim()])).toEqual([
			['body:not(.theme-light) .dromos-root .dromos-portrait-art.has-painted-figure image:not(.dromos-portrait-lamp)', 'var(--dromos-portrait-night)'],
		]);
	});

	it('shows the lantern\'s light in the dark theme only, as the drawn bust\'s glow (portrait-lantern S1)', () => {
		const lamps = rules().filter(({ selector }) => selector.includes('dromos-portrait-lamp') && !selector.includes(':not(.dromos-portrait-lamp)'));

		expect(lamps.map(({ selector, body }) => [selector, body.trim()])).toEqual([['.theme-light .dromos-root .dromos-portrait-lamp', 'display: none;']]);
	});
});

const es = createTranslator('es');

function standing(stageLevel: number, days: number): StageStanding {
	const counted = countedEvidence({ totalSkills: 14, level: stageLevel, days });
	return { stage: stageFor(counted), evidence: counted, steps: LATER_STAGE_IDS.map((stage) => ({ stage, requirements: stageProgress(counted, DEFAULT_STAGE_RULES[stage]), xpLeft: 0 })), totalXp: 135, gameStart: '2026-11-01' };
}

describe('The plaque and the stage card show the painted portrait (painted-portrait S1, S4)', () => {
	const view = characterCardView({ name: 'Nicolás', title: '', level: 2, totalXp: 135, xpIntoLevel: 35, xpToNext: 248, stats: { fuerza: 0, vitalidad: 0, inteligencia: 0, sabiduria: 0, espiritu: 0, disciplina: 0 }, gameStart: '2026-11-01' }, es);

	it('paints the plaque\'s portrait, as a button and as a picture, and draws it without a painting', () => {
		const card = (props: Partial<Parameters<typeof CharacterCard>[0]>): string => renderToStaticMarkup(<CharacterCard view={view} footer={null} avatar={RUNNER} {...props} />);

		expect(card({ painting: bustArtView(art, RUNNER), onOpenStages: () => undefined })).toContain(figure('app://v/portrait-runner.webp'));
		expect(card({ painting: bustArtView(art, RUNNER) })).toContain(figure('app://v/portrait-runner.webp'));
		expect(card({ painting: null })).toBe(card({}));
		expect(card({})).not.toContain('<image');
	});

	it('paints the stage card\'s bust and each stage of the road that has its portrait, the passed ones without objects, and draws the others', () => {
		const traveller: AvatarView = { stage: 'traveller', objects: ['maestro'] };
		const at = standing(12, 640);
		const card = stageCardView({ ...at, stage: 'traveller' }, traveller, 'Nicolás', '2026-11-12', es, art);
		const html = renderToStaticMarkup(<StageCard view={card} />);

		expect(card.painting).toEqual({ src: 'app://v/portrait-traveller.webp', objects: { maestro: 'app://v/object-maestro.webp' }, lamp: null, hands: {} });
		expect(card.road.map((cell) => cell.painting?.src ?? null)).toEqual([
			'app://v/portrait-runner.webp',
			null,
			null,
			null,
			null,
			'app://v/portrait-traveller.webp',
			null,
			null,
			null,
			null,
			null,
			'app://v/portrait-sage.webp',
		]);
		expect(card.road[0]?.painting?.objects).toEqual({});
		expect(card.road[0]?.painting?.lamp).toBe('app://v/portrait-runner-lamp.webp');
		expect(html).toContain(`${figure('app://v/portrait-runner.webp')}${lamp('app://v/portrait-runner-lamp.webp')}`);
		expect(html.split(figure('app://v/portrait-traveller.webp'))).toHaveLength(3);
		expect(html).toContain(figure('app://v/portrait-runner.webp'));
		expect(stageCardView({ ...at, stage: 'traveller' }, traveller, 'Nicolás', '2026-11-12', es).painting).toBeNull();
		expect(renderToStaticMarkup(<StageCard view={stageCardView({ ...at, stage: 'traveller' }, traveller, 'Nicolás', '2026-11-12', es)} />)).not.toContain('<image');
	});
});
