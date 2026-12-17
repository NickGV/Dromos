import type { ArtScene, PaintingVariant, SceneArt, ScenePainting } from '../../domain';
import type { PaintingShown } from '../../ports';
import { chooseVariant, neededWidth, type PaintingBox, type PaintingVariants } from './paintingVariants';

/**
 * How one scene shows its paintings (own-art S3): a class per theme that has one, which the
 * stylesheet keys on to hide the drawing in that theme only, and each painting's URL as a custom
 * property for the background layer.
 */
export interface ScenePaintingView {
	/** `has-art-light`, `has-art-dark`, or both. */
	readonly className: string;
	/** `--dromos-art-light` and `--dromos-art-dark`, each a CSS `url("…")`. */
	readonly style: Readonly<Record<string, string>>;
	/** The loops that play over the paintings, one per theme that has one (scene-video S1-S4). */
	readonly videos: readonly SceneVideoView[];
	/**
	 * The smaller variants of each theme's painting that has some (perf S6); absent when none has. `style` and
	 * the posters name the originals, the large files: `sizedPaintingView` swaps in what the scene's box needs.
	 */
	readonly variants?: Readonly<Partial<Record<'light' | 'dark', PaintingVariants>>>;
}

/**
 * A theme's video and its painting, the poster it shows until it plays and whenever it cannot. A scene
 * that has not measured its box yet has no poster for a painting with variants (perf S6).
 */
export interface SceneVideoView {
	readonly theme: 'light' | 'dark';
	readonly src: string;
	readonly poster?: string;
}

/**
 * Each scene's view, `null` for a scene without paintings. The landscape's here leaves out its dawn and
 * dusk: the scene above every screen takes `landscapeArtView`, which chooses by the time of day.
 */
export type SceneArtView = Readonly<Record<ArtScene, ScenePaintingView | null>>;

/** A CSS `url("…")` for `url`, with what would end the string escaped and line breaks dropped. */
export function cssUrl(url: string): string {
	return `url("${url.replace(/[\n\r\f]/g, '').replace(/["\\]/g, '\\$&')}")`;
}

export function scenePaintingView(painting: ScenePainting): ScenePaintingView | null {
	const classes: string[] = [];
	const style: Record<string, string> = {};
	const videos: SceneVideoView[] = [];
	if (painting.light !== null) {
		classes.push('has-art-light');
		style['--dromos-art-light'] = cssUrl(painting.light);
		if (painting.lightVideo !== null) videos.push({ theme: 'light', src: painting.lightVideo, poster: painting.light });
	}
	if (painting.dark !== null) {
		classes.push('has-art-dark');
		style['--dromos-art-dark'] = cssUrl(painting.dark);
		if (painting.darkVideo !== null) videos.push({ theme: 'dark', src: painting.darkVideo, poster: painting.dark });
	}
	if (classes.length === 0) return null;
	const variants = variantsOf(painting.light, painting.lightVariants, painting.dark, painting.darkVariants);
	return variants === null ? { className: classes.join(' '), style, videos } : { className: classes.join(' '), style, videos, variants };
}

/** Each theme's painting with its variants, `null` when no theme has any. */
function variantsOf(light: string | null, lightVariants: readonly PaintingVariant[] | undefined, dark: string | null, darkVariants: readonly PaintingVariant[] | undefined): ScenePaintingView['variants'] | null {
	const found: { light?: PaintingVariants; dark?: PaintingVariants } = {};
	if (light !== null && lightVariants !== undefined && lightVariants.length > 0) found.light = { original: light, variants: lightVariants };
	if (dark !== null && darkVariants !== undefined && darkVariants.length > 0) found.dark = { original: dark, variants: darkVariants };
	return found.light === undefined && found.dark === undefined ? null : found;
}

/**
 * The view a scene paints once it knows its box (perf S6): each theme that has variants takes the one its
 * box needs, in the stylesheet's custom property and in its video's poster, and the others stay as they
 * are. Without a box yet (`null`) those themes paint nothing and name no poster, so the first frame never
 * loads a large original that a variant would have replaced; the scene measures before it is shown. A view
 * without variants is returned as it is.
 */
export function sizedPaintingView<V extends ScenePaintingView>(view: V, box: PaintingBox | null): V {
	const variants = view.variants;
	if (variants === undefined) return view;
	const style: Record<string, string> = { ...view.style };
	for (const theme of ['light', 'dark'] as const) {
		const painting = variants[theme];
		if (painting === undefined) continue;
		if (box === null) delete style[`--dromos-art-${theme}`];
		else style[`--dromos-art-${theme}`] = cssUrl(chooseVariant(painting, box));
	}
	const videos = view.videos.map((video) => {
		const painting = variants[video.theme];
		return painting === undefined ? video : { ...video, poster: box === null ? undefined : chooseVariant(painting, box) };
	});
	return { ...view, style, videos };
}

/**
 * The file name inside a CSS `url("…")` this module made with `cssUrl` (perf S8): the last segment of the URL,
 * without its host, its path or the cache query Obsidian adds. `null` for anything that is not a `url("…")`.
 */
export function paintingFileName(cssValue: string | undefined): string | null {
	const url = /^url\("(.*)"\)$/s.exec(cssValue ?? '')?.[1]?.replace(/\\(.)/g, '$1');
	const last = (url ?? '').split(/[?#]/)[0]?.split('/').pop() ?? '';
	if (last === '') return null;
	try {
		return decodeURIComponent(last);
	} catch {
		return last;
	}
}

/** What decides which theme a scene paints: the app's theme, and whether a Library scene is in its night hours. */
export interface ThemeSetting {
	readonly lightTheme: boolean;
	readonly night: boolean;
}

/**
 * The theme whose painting a scene shows, as the stylesheet picks it (perf S8): the dark painting in the
 * dark theme; in the light theme the light painting, which at night turns to the dark one when the scene has
 * it. `null` when the theme has no painting, and the drawing shows.
 */
export function shownTheme(setting: ThemeSetting, has: { readonly light: boolean; readonly dark: boolean }): 'light' | 'dark' | null {
	if (!setting.lightTheme) return has.dark ? 'dark' : null;
	if (setting.night && has.dark) return 'dark';
	return has.light ? 'light' : null;
}

/**
 * What a scene painted once it chose its files with `sizedPaintingView` (perf S8): the scene, the theme it
 * shows, the file name it chose, its box and the width the box needs. `null` before the box is measured, or
 * when the shown theme has no painting.
 */
export function shownPainting(sized: ScenePaintingView, scene: string, setting: ThemeSetting, box: PaintingBox | null): PaintingShown | null {
	if (box === null) return null;
	const theme = shownTheme(setting, { light: '--dromos-art-light' in sized.style, dark: '--dromos-art-dark' in sized.style });
	if (theme === null) return null;
	const file = paintingFileName(sized.style[`--dromos-art-${theme}`]);
	if (file === null) return null;
	const variants = sized.variants?.[theme];
	return { scene, theme, file, box, pixelsNeeded: variants === undefined ? null : neededWidth(variants, box) };
}

export function sceneArtView(art: SceneArt): SceneArtView {
	return {
		wall: scenePaintingView(art.wall),
		desk: scenePaintingView(art.desk),
		shelf: scenePaintingView(art.shelf),
		archive: scenePaintingView(art.archive),
		shop: scenePaintingView(art.shop),
		esdras: scenePaintingView(art.esdras),
		landscape: scenePaintingView(art.landscape),
	};
}

/** Esdras's painted portrait (letter-art S2): each theme's image, `null` for a theme without one. */
export interface PortraitPaintingView {
	readonly light: string | null;
	readonly dark: string | null;
}

/**
 * The portrait's images, or `null` without any, which keeps the drawn scribe. A video beside it is never
 * taken: Home is always on screen, and nothing on it plays (letter-art S3).
 */
export function portraitPaintingView(painting: ScenePainting): PortraitPaintingView | null {
	return painting.light === null && painting.dark === null ? null : { light: painting.light, dark: painting.dark };
}
