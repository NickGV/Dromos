/** What a scene painted (perf S8): which painting of which scene and theme, in which box, and what the box needs. */
export interface PaintingShown {
	/** The scene that paints: `wall`, `desk`, `shelf`, `card`, `archive`, `shop`, `esdras`, `landscape`. */
	readonly scene: string;
	/** The theme the painting is shown in. */
	readonly theme: 'light' | 'dark';
	/** The file name the scene chose in the art folder: a name only, never a path or a URL. */
	readonly file: string;
	/** The box it paints, in CSS pixels, and the pixel ratio of the screen. */
	readonly box: { readonly width: number; readonly height: number; readonly ratio: number };
	/** The width in device pixels the box needs, from `pixelsNeeded`; `null` for a painting without variants, which has no aspect to cover with. */
	readonly pixelsNeeded: number | null;
}

/** Told what each scene paints, so the performance report can say which painting every scene uses. */
export interface PaintingReporter {
	paintingShown(entry: PaintingShown): void;
}
