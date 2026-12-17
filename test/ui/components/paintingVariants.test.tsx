import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SceneLayers } from '../../../src/ui/atoms/SceneLayers';
import { Scene } from '../../../src/ui/organisms/Scene';
import { landscapeArtView } from '../../../src/ui/presenters/landscapeArtView';
import { scenePaintingView } from '../../../src/ui/presenters/sceneArtView';
import { noop } from './homeDeps';

const variants = [{ width: 1080, height: 338, url: 'app://v/landscape-light.1080x338.webp' }];
const big = { light: 'app://v/landscape-light.webp', dark: 'app://v/landscape-dark.webp', lightVideo: 'app://v/landscape-light.webm', darkVideo: null, dawn: null, dusk: null, dawnVideo: null, duskVideo: null };

describe('a scene with painting variants, before it has measured its box (perf S6)', () => {
	it('keeps the painted look but names no file: the large originals are never requested by the first frame', () => {
		const view = landscapeArtView({ ...big, lightVariants: variants }, 'day');
		const html = renderToStaticMarkup(<Scene screen="home" offline={false} onGo={noop} onSettings={null} painting={view} />);

		expect(html).toContain('dromos-scene has-art-light has-art-dark');
		expect(html).not.toContain('landscape-light.webp');
		expect(html).not.toContain('--dromos-art-light');
		expect(html).toContain('src="app://v/landscape-light.webm"');
		expect(html).not.toContain('poster=');
	});

	it('does the same for a library scene and its video', () => {
		const view = scenePaintingView({ light: 'app://v/wall-light.webp', dark: null, lightVideo: 'app://v/wall-light.webm', darkVideo: null, lightVariants: [{ width: 1080, height: 534, url: 'app://v/wall-light.1080x534.webp' }] });
		const html = renderToStaticMarkup(<SceneLayers scene="wall" drawing={null} painting={view}>text</SceneLayers>);

		expect(html).toContain('has-art-light');
		expect(html).not.toContain('wall-light.webp');
		expect(html).not.toContain('poster=');
	});

	it('leaves a scene without variants as it was: the originals in the style and the posters, nothing to measure', () => {
		const view = landscapeArtView(big, 'day');
		const html = renderToStaticMarkup(<Scene screen="home" offline={false} onGo={noop} onSettings={null} painting={view} />);

		expect(html).toContain('--dromos-art-light:url(&quot;app://v/landscape-light.webp&quot;)');
		expect(html).toContain('poster="app://v/landscape-light.webp"');
	});
});
