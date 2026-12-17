/**
 * What can show a painting from the vault (own-art S2): the Library's wall, desk and shelf, the archive
 * room, the Shop's stall (shop-art S1), named `shop` in the art folder, Esdras's portrait in his
 * letter (letter-art S2), `esdras`, and the landscape above every screen (landscape-art S1).
 */
export const ART_SCENES = ['wall', 'desk', 'shelf', 'archive', 'shop', 'esdras', 'landscape'] as const;
export type ArtScene = (typeof ART_SCENES)[number];

/**
 * One scene's paintings, and the short loop that plays over each (scene-video S1): the URL Obsidian
 * serves each file at, `null` for a theme without one. A video is only ever set beside its theme's
 * painting, its still frame and fallback (scene-video S2).
 */
export interface ScenePainting {
	readonly light: string | null;
	readonly dark: string | null;
	readonly lightVideo: string | null;
	readonly darkVideo: string | null;
	/** Smaller copies of the light painting, by width (perf S6); absent without any, so a folder with none reads as it always did. */
	readonly lightVariants?: readonly PaintingVariant[];
	/** Smaller copies of the dark painting, by width; absent without any. */
	readonly darkVariants?: readonly PaintingVariant[];
}

/**
 * A smaller copy of a painting (perf S6), `<name>.<width>x<height>.<ext>` in the art folder: its size comes
 * from its name, so nothing has to decode it to know whether it is large enough for a screen.
 */
export interface PaintingVariant {
	readonly width: number;
	readonly height: number;
	readonly url: string;
}

/**
 * The landscape's paintings (landscape-art S1, S4): the day (`light`) and the night (`dark`), and the
 * light theme's dawn and dusk, `null` without one, each with its own loop (S3), set only beside it.
 */
export interface LandscapePainting extends ScenePainting {
	readonly dawn: string | null;
	readonly dusk: string | null;
	readonly dawnVideo: string | null;
	readonly duskVideo: string | null;
	/** Smaller copies of the dawn painting, by width; absent without any. */
	readonly dawnVariants?: readonly PaintingVariant[];
	/** Smaller copies of the dusk painting, by width; absent without any. */
	readonly duskVariants?: readonly PaintingVariant[];
}

/** Every scene's paintings, the landscape with its dawn and dusk. */
export interface SceneArt extends Readonly<Record<ArtScene, ScenePainting>> {
	readonly landscape: LandscapePainting;
}

/** A file of the art folder: its name and the URL Obsidian serves it at. */
export interface ArtFile {
	readonly name: string;
	readonly url: string;
}

const NONE: ScenePainting = { light: null, dark: null, lightVideo: null, darkVideo: null };

/** No painting anywhere: every scene keeps its drawing. */
export const NO_SCENE_ART: SceneArt = { wall: NONE, desk: NONE, shelf: NONE, archive: NONE, shop: NONE, esdras: NONE, landscape: { ...NONE, dawn: null, dusk: null, dawnVideo: null, duskVideo: null } };

/** The formats a painting may have, in the order one is chosen when a painting has several files; `jpeg` is `jpg`. */
const EXTENSIONS = ['webp', 'png', 'jpg', 'jpeg'] as const;

/** The formats a video may have, in the same order of choice (scene-video S1). */
const VIDEO_EXTENSIONS = ['webm', 'mp4'] as const;

/** Finds a file of the art folder by its name without its extension, among the extensions given in their order. */
export type ArtFileFinder = (name: string, extensions?: readonly string[]) => string | null;

/**
 * The one name matcher every painting is found with (own-art S4): `find(name)` is the URL of
 * `<name>.<ext>` for the first extension in the order given (by default a painting's: webp, then
 * png, then jpg or jpeg) that has a file, names in any case, and `null` without one. When two files
 * differ only in case, the first listed wins.
 */
export function artFileFinder(files: readonly ArtFile[]): ArtFileFinder {
	const byName = new Map<string, string>();
	for (const file of files) {
		const name = file.name.toLowerCase();
		if (!byName.has(name)) byName.set(name, file.url);
	}
	return (name, extensions = EXTENSIONS) => {
		for (const extension of extensions) {
			const url = byName.get(`${name.toLowerCase()}.${extension}`);
			if (url !== undefined) return url;
		}
		return null;
	};
}

/** A file name such as `wall-dark.1080x534.webp`: the painting's name, a width and a height from 1, and an extension. */
const VARIANT_NAME = /^(?<name>.+)\.(?<width>[1-9]\d*)x(?<height>[1-9]\d*)\.(?<extension>[^.]+)$/i;

/**
 * The variants of the painting called `name` (perf S6), smallest first: each file `<name>.<width>x<height>.<ext>`
 * is one, by the same rules as a painting (`artFileFinder`: the extension order, names in any case, the first
 * listed of two that differ only in case), and one per width. A painting's variants are the caller's to ask for
 * only when the painting exists.
 */
function variantsOf(files: readonly ArtFile[], find: ArtFileFinder, name: string): readonly PaintingVariant[] {
	const wanted = name.toLowerCase();
	const byWidth = new Map<number, PaintingVariant>();
	for (const file of files) {
		const { name: of, width: w, height: h } = VARIANT_NAME.exec(file.name)?.groups ?? {};
		if (of === undefined || w === undefined || h === undefined || of.toLowerCase() !== wanted || byWidth.has(Number(w))) continue;
		const url = find(`${wanted}.${w}x${h}`);
		if (url !== null) byWidth.set(Number(w), { width: Number(w), height: Number(h), url });
	}
	return [...byWidth.values()].sort((a, b) => a.width - b.width);
}

/**
 * The paintings found among the files of the art folder (own-art S4): `<scene>-light.<ext>` and
 * `<scene>-dark.<ext>`, with `<ext>` one of `webp`, `png`, `jpg` (or `jpeg`), names in any case.
 * When one painting has several files, webp wins, then png, then jpg. A theme without its file
 * stays `null`, even when the other theme has one; any other file is ignored. Beside a painting, a
 * `<scene>-<theme>.webm` (or `.mp4`, webm first) is its video (scene-video S1); a video whose
 * theme has no painting is ignored (S2). The landscape also has `landscape-dawn` and `landscape-dusk`,
 * with their videos, by the same rules (landscape-art S3, S4); no other scene has them. Beside a painting,
 * `<scene>-<theme>.<width>x<height>.<ext>` files are its smaller variants (perf S6), listed by width; one whose
 * painting is missing is ignored, and a painting without any has no variants property.
 */
export function sceneArtFrom(files: readonly ArtFile[]): SceneArt {
	const find = artFileFinder(files);
	const first = (scene: ArtScene, theme: 'light' | 'dark' | 'dawn' | 'dusk', extensions: readonly string[]): string | null => find(`${scene}-${theme}`, extensions);
	/** `{ [key]: variants }` for a painting that has some, and nothing otherwise: a folder without variants reads as it always did. */
	const variants = <K extends string>(key: K, scene: ArtScene, theme: 'light' | 'dark' | 'dawn' | 'dusk', painting: string | null): { readonly [P in K]?: readonly PaintingVariant[] } => {
		const found = painting === null ? [] : variantsOf(files, find, `${scene}-${theme}`);
		return (found.length === 0 ? {} : { [key]: found }) as { readonly [P in K]?: readonly PaintingVariant[] };
	};
	const sceneOf = (scene: ArtScene): ScenePainting => {
		const light = first(scene, 'light', EXTENSIONS);
		const dark = first(scene, 'dark', EXTENSIONS);
		return {
			light,
			dark,
			lightVideo: light === null ? null : first(scene, 'light', VIDEO_EXTENSIONS),
			darkVideo: dark === null ? null : first(scene, 'dark', VIDEO_EXTENSIONS),
			...variants('lightVariants', scene, 'light', light),
			...variants('darkVariants', scene, 'dark', dark),
		};
	};
	const dawn = first('landscape', 'dawn', EXTENSIONS);
	const dusk = first('landscape', 'dusk', EXTENSIONS);
	const landscape: LandscapePainting = {
		...sceneOf('landscape'),
		dawn,
		dusk,
		dawnVideo: dawn === null ? null : first('landscape', 'dawn', VIDEO_EXTENSIONS),
		duskVideo: dusk === null ? null : first('landscape', 'dusk', VIDEO_EXTENSIONS),
		...variants('dawnVariants', 'landscape', 'dawn', dawn),
		...variants('duskVariants', 'landscape', 'dusk', dusk),
	};
	return { wall: sceneOf('wall'), desk: sceneOf('desk'), shelf: sceneOf('shelf'), archive: sceneOf('archive'), shop: sceneOf('shop'), esdras: sceneOf('esdras'), landscape };
}
