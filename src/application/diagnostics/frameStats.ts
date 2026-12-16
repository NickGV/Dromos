/** A frame gap longer than this many milliseconds counts as slow. */
export const SLOW_FRAME_MS = 50;

/** What a run of animation frames looked like. */
export interface FrameStats {
	/** Frames counted: the intervals between consecutive timestamps. */
	readonly frames: number;
	/** Frames whose gap to the previous one was over {@link SLOW_FRAME_MS}. */
	readonly slow: number;
	/** The longest gap, in ms. */
	readonly worstMs: number;
}

/**
 * Summarizes `requestAnimationFrame` timestamps (ms, ascending). Fewer than two usable timestamps give
 * zeros, and a timestamp that is not a finite number is skipped, so the result is never `NaN`.
 */
export function frameStats(timestamps: readonly number[]): FrameStats {
	const usable = timestamps.filter((stamp) => Number.isFinite(stamp));
	let slow = 0;
	let worstMs = 0;
	for (let i = 1; i < usable.length; i++) {
		const gap = Math.max(0, (usable[i] as number) - (usable[i - 1] as number));
		if (gap > SLOW_FRAME_MS) slow += 1;
		if (gap > worstMs) worstMs = gap;
	}
	return { frames: Math.max(0, usable.length - 1), slow, worstMs };
}
