import type { Painting, PaintingShown } from '../../ports';

/** The image files of the art folder: the ones a scene paints with, and the walker's, the portrait's and the objects'. */
export const IMAGE_FILE = /\.(webp|png|jpe?g)$/i;

/** One painting a scene showed, with the URL of its file in the art folder, `null` when the file is gone. */
export interface ArtTarget {
	readonly shown: PaintingShown;
	readonly url: string | null;
}

/**
 * What the Art probe decodes (perf S8): the file each scene showed, and nothing else. Every other image of
 * the folder (the paintings not shown, their variants, the walker's, the portrait's and the objects') is only
 * counted in `notDecoded`.
 */
export function planArtDecodes(shown: readonly PaintingShown[], files: readonly Painting[]): { readonly targets: readonly ArtTarget[]; readonly notDecoded: number } {
	const targets = shown.map((entry) => ({ shown: entry, url: files.find((file) => file.name === entry.file)?.url ?? null }));
	const decoded = new Set(shown.map((entry) => entry.file));
	const notDecoded = files.filter((file) => IMAGE_FILE.test(file.name) && !decoded.has(file.name)).length;
	return { targets, notDecoded };
}
