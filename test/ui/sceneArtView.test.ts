import { describe, expect, it } from 'vitest';
import { NO_SCENE_ART } from '../../src/domain';
import { cssUrl, paintingFileName, portraitPaintingView, sceneArtView, scenePaintingView, shownPainting, shownTheme, sizedPaintingView } from '../../src/ui/presenters/sceneArtView';

describe('scenePaintingView: what a scene needs to show its paintings (own-art S3)', () => {
	it('marks each theme that has a painting and passes its URL to the stylesheet', () => {
		expect(scenePaintingView({ light: 'app://v/wall-light.webp', dark: 'app://v/wall-dark.webp', lightVideo: null, darkVideo: null })).toEqual({
			className: 'has-art-light has-art-dark',
			style: { '--dromos-art-light': 'url("app://v/wall-light.webp")', '--dromos-art-dark': 'url("app://v/wall-dark.webp")' },
			videos: [],
		});
	});

	it('marks only the theme that has one, so the other keeps its drawing', () => {
		expect(scenePaintingView({ light: null, dark: 'app://v/desk-dark.webp', lightVideo: null, darkVideo: null })).toEqual({
			className: 'has-art-dark',
			style: { '--dromos-art-dark': 'url("app://v/desk-dark.webp")' },
			videos: [],
		});
	});

	it('plays each theme\'s video over its painting, the painting as its still frame (scene-video S2, S4)', () => {
		const view = scenePaintingView({ light: 'app://v/archive-light.webp', dark: 'app://v/archive-dark.webp', lightVideo: null, darkVideo: 'app://v/archive-dark.webm' });
		expect(view?.videos).toEqual([{ theme: 'dark', src: 'app://v/archive-dark.webm', poster: 'app://v/archive-dark.webp' }]);
		expect(view?.className).toBe('has-art-light has-art-dark');
	});

	it('gives nothing to a scene without paintings', () => {
		expect(scenePaintingView({ light: null, dark: null, lightVideo: null, darkVideo: null })).toBeNull();
	});
});

describe('sceneArtView', () => {
	it('gives each scene its view, none when no painting was found', () => {
		expect(sceneArtView(NO_SCENE_ART)).toEqual({ wall: null, desk: null, shelf: null, archive: null, shop: null, esdras: null, landscape: null });
		expect(sceneArtView({ ...NO_SCENE_ART, shop: { light: 'app://v/shop-light.webp', dark: null, lightVideo: null, darkVideo: null } }).shop?.className).toBe('has-art-light');
		expect(sceneArtView({ ...NO_SCENE_ART, shelf: { light: null, dark: 'app://v/s.webp', lightVideo: null, darkVideo: null } }).shelf?.className).toBe('has-art-dark');
		expect(sceneArtView({ ...NO_SCENE_ART, archive: { light: 'app://v/a.png', dark: null, lightVideo: null, darkVideo: null } }).archive?.className).toBe('has-art-light');
	});
});

describe('portraitPaintingView: Esdras\'s painted portrait (letter-art S2, S3)', () => {
	it('gives the URL of each theme\'s portrait, null for a theme without one', () => {
		expect(portraitPaintingView({ light: null, dark: 'app://v/esdras-dark.webp', lightVideo: null, darkVideo: null })).toEqual({ light: null, dark: 'app://v/esdras-dark.webp' });
	});

	it('never takes a video: nothing plays on Home', () => {
		expect(portraitPaintingView({ light: 'app://v/esdras-light.webp', dark: null, lightVideo: 'app://v/esdras-light.webm', darkVideo: null })).toEqual({ light: 'app://v/esdras-light.webp', dark: null });
	});

	it('gives nothing without a portrait, so the drawn scribe stays', () => {
		expect(portraitPaintingView(NO_SCENE_ART.esdras)).toBeNull();
	});
});

describe('cssUrl', () => {
	it('quotes the URL and escapes what would end the CSS string', () => {
		expect(cssUrl('app://v/Dromos/Arte/wall-dark.webp?1732540800')).toBe('url("app://v/Dromos/Arte/wall-dark.webp?1732540800")');
		expect(cssUrl('app://v/a"b\\c\nd.png')).toBe('url("app://v/a\\"b\\\\cd.png")');
	});
});

describe('scenePaintingView and sizedPaintingView: the variant a scene paints with (perf S6)', () => {
	const v = (width: number, height: number, url: string) => ({ width, height, url });
	const light = [v(1080, 338, 'app://v/l.1080x338.webp'), v(1920, 600, 'app://v/l.1920x600.webp')];
	const dark = [v(1080, 338, 'app://v/d.1080x338.webp')];
	const painting = { light: 'app://v/l.webp', dark: 'app://v/d.webp', lightVideo: 'app://v/l.webm', darkVideo: 'app://v/d.webm', lightVariants: light, darkVariants: dark };
	const phone = { width: 384, height: 200, ratio: 2.81 };

	it('hands over each theme\'s variants beside the originals, and nothing for a painting without any', () => {
		expect(scenePaintingView(painting)?.variants).toEqual({ light: { original: 'app://v/l.webp', variants: light }, dark: { original: 'app://v/d.webp', variants: dark } });
		expect(scenePaintingView({ ...painting, darkVariants: undefined })?.variants).toEqual({ light: { original: 'app://v/l.webp', variants: light } });
		const plain = scenePaintingView({ light: 'app://v/l.webp', dark: null, lightVideo: null, darkVideo: null });
		expect(plain).not.toHaveProperty('variants');
	});

	it('keeps the originals in the style and the posters, for a screen that is not measured', () => {
		const view = scenePaintingView(painting);
		expect(view?.style['--dromos-art-light']).toBe('url("app://v/l.webp")');
		expect(view?.videos).toEqual([{ theme: 'light', src: 'app://v/l.webm', poster: 'app://v/l.webp' }, { theme: 'dark', src: 'app://v/d.webm', poster: 'app://v/d.webp' }]);
	});

	it('paints each theme with the variant its box needs, and the video posters with the same ones', () => {
		const view = sizedPaintingView(scenePaintingView(painting)!, phone);
		// The dark painting has only a 1080 variant, which is short of the 1800 the phone needs: its original shows.
		const small = sizedPaintingView(scenePaintingView(painting)!, { width: 300, height: 90, ratio: 2 });
		expect(small.style).toEqual({ '--dromos-art-light': 'url("app://v/l.1080x338.webp")', '--dromos-art-dark': 'url("app://v/d.1080x338.webp")' });
		expect(small.videos).toEqual([{ theme: 'light', src: 'app://v/l.webm', poster: 'app://v/l.1080x338.webp' }, { theme: 'dark', src: 'app://v/d.webm', poster: 'app://v/d.1080x338.webp' }]);
		expect(view.style).toEqual({ '--dromos-art-light': 'url("app://v/l.1920x600.webp")', '--dromos-art-dark': 'url("app://v/d.webp")' });
		expect(view.videos).toEqual([{ theme: 'light', src: 'app://v/l.webm', poster: 'app://v/l.1920x600.webp' }, { theme: 'dark', src: 'app://v/d.webm', poster: 'app://v/d.webp' }]);
		expect(view.className).toBe('has-art-light has-art-dark');
	});

	it('falls back to the original when no variant covers the box, posters included', () => {
		const view = sizedPaintingView(scenePaintingView(painting)!, { width: 1600, height: 500, ratio: 2 });
		expect(view.style['--dromos-art-light']).toBe('url("app://v/l.webp")');
		expect(view.style['--dromos-art-dark']).toBe('url("app://v/d.webp")');
		expect(view.videos.map((video) => video.poster)).toEqual(['app://v/l.webp', 'app://v/d.webp']);
	});

	it('paints nothing, loads nothing, before the box is measured: the originals are the large files', () => {
		const view = sizedPaintingView(scenePaintingView(painting)!, null);
		expect(view.style).toEqual({});
		expect(view.className).toBe('has-art-light has-art-dark');
		expect(view.videos.map((video) => video.poster)).toEqual([undefined, undefined]);
	});

	it('gives a view without variants back as it is, measured or not', () => {
		const plain = scenePaintingView({ light: 'app://v/l.webp', dark: null, lightVideo: 'app://v/l.webm', darkVideo: null })!;
		expect(sizedPaintingView(plain, phone)).toBe(plain);
		expect(sizedPaintingView(plain, null)).toBe(plain);
	});

	it('leaves a theme without variants on its original while the other is sized', () => {
		const view = sizedPaintingView(scenePaintingView({ ...painting, darkVariants: undefined })!, phone);
		expect(view.style['--dromos-art-dark']).toBe('url("app://v/d.webp")');
		expect(view.style['--dromos-art-light']).toBe('url("app://v/l.1920x600.webp")');
	});
});

describe('paintingFileName: the file a scene chose, from the CSS value it painted with (perf S8)', () => {
	it('keeps the file name only, never the path, the host or the cache query', () => {
		expect(paintingFileName(cssUrl('app://abc123/C:/Users/me/logos/Dromos/Arte/wall-light.1920x600.webp?1700000000'))).toBe('wall-light.1920x600.webp');
		expect(paintingFileName(cssUrl('capacitor://localhost/_capacitor_file_/Documents/logos/Dromos/Arte/desk-dark.webp'))).toBe('desk-dark.webp');
	});

	it('decodes an escaped name, and gives nothing for no painting', () => {
		expect(paintingFileName(cssUrl('app://v/Arte/mi%20pintura.webp'))).toBe('mi pintura.webp');
		expect(paintingFileName(undefined)).toBeNull();
		expect(paintingFileName('none')).toBeNull();
	});
});

describe('shownTheme: the theme a scene paints (perf S8)', () => {
	it('is the dark painting in the dark theme, and nothing when there is none', () => {
		expect(shownTheme({ lightTheme: false, night: false }, { light: true, dark: true })).toBe('dark');
		expect(shownTheme({ lightTheme: false, night: false }, { light: true, dark: false })).toBeNull();
	});

	it('is the light painting in the light theme, and nothing when there is none', () => {
		expect(shownTheme({ lightTheme: true, night: false }, { light: true, dark: true })).toBe('light');
		expect(shownTheme({ lightTheme: true, night: false }, { light: false, dark: true })).toBeNull();
	});

	it('turns to the dark painting at night in the light theme, and keeps a lone light painting', () => {
		expect(shownTheme({ lightTheme: true, night: true }, { light: true, dark: true })).toBe('dark');
		expect(shownTheme({ lightTheme: true, night: true }, { light: true, dark: false })).toBe('light');
	});
});

describe('shownPainting: what a scene reports it painted (perf S8)', () => {
	const v = (width: number, height: number, url: string) => ({ width, height, url });
	const painting = { light: 'app://v/Arte/l.webp', dark: 'app://v/Arte/d.webp', lightVideo: null, darkVideo: null, lightVariants: [v(1080, 338, 'app://v/Arte/l.1080x338.webp'), v(1920, 600, 'app://v/Arte/l.1920x600.webp')] };
	const phone = { width: 384, height: 200, ratio: 2.81 };
	const dark = { lightTheme: false, night: false };
	const light = { lightTheme: true, night: false };

	it('names the scene, the theme, the file it chose, the box and the width the box needs', () => {
		const view = sizedPaintingView(scenePaintingView(painting)!, phone);
		const shown = shownPainting(view, 'wall', light, phone);
		expect(shown).toMatchObject({ scene: 'wall', theme: 'light', file: 'l.1920x600.webp', box: phone });
		// The same width `chooseVariant` sized the box by: 3.2 x 200 x 2.81 is about 1800 device pixels.
		expect(shown?.pixelsNeeded).toBeGreaterThan(1790);
		expect(shown?.pixelsNeeded).toBeLessThan(1810);
	});

	it('reports a painting without variants by its file, with no width needed', () => {
		const plain = scenePaintingView({ light: null, dark: 'app://v/Arte/shop-dark.webp', lightVideo: null, darkVideo: null })!;
		expect(shownPainting(plain, 'shop', dark, phone)).toEqual({ scene: 'shop', theme: 'dark', file: 'shop-dark.webp', box: phone, pixelsNeeded: null });
	});

	it('reports the dark painting of a scene at night in the light theme', () => {
		const view = sizedPaintingView(scenePaintingView(painting)!, phone);
		expect(shownPainting(view, 'wall', { lightTheme: true, night: true }, phone)?.file).toBe('d.webp');
	});

	it('reports nothing before the box is measured, or for a theme with no painting', () => {
		const view = sizedPaintingView(scenePaintingView(painting)!, null);
		expect(shownPainting(view, 'wall', light, null)).toBeNull();
		const lightOnly = scenePaintingView({ light: 'app://v/Arte/l.webp', dark: null, lightVideo: null, darkVideo: null })!;
		expect(shownPainting(lightOnly, 'wall', dark, phone)).toBeNull();
	});
});
