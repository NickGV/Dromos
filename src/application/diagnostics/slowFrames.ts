import type { DromosWork, DromosWorkName } from '../../ports';
import { SLOW_FRAME_MS } from './frameStats';

/**
 * Where a slow frame's time went (perf S8, S11). The types hold milliseconds and who ran, never a script URL,
 * a path or the name of another plugin: the origin of a script is reduced to one of four values before
 * anything is kept.
 */

/** Who ran a script: this plugin, Obsidian itself (or the WebView), any other plugin (never named), or a script with no source. */
export type ScriptOrigin = 'dromos' | 'obsidian' | 'plugin' | 'unnamed';

/** The id of this plugin, as Obsidian names it in a script's source. */
export const DROMOS_PLUGIN_ID = 'dromos';

/** The most slow frames the report attributes. */
export const MAX_SLOW_FRAMES = 10;

/** A plugin's id as it appears anywhere in a script's source: after `plugin:`, or as the folder after `/plugins/`. */
const PLUGIN_ID = /(?:plugin:|[\\/]plugins[\\/])([^\\/:?#&\s;,'")]+)/g;

/**
 * Who a script belongs to, from its `sourceURL` (perf S11). Obsidian runs a plugin's code under
 * `plugin:<id>`, and the file's own URL holds `/plugins/<id>/`; either may sit anywhere in the source,
 * because the WebView may prefix or wrap it. This plugin's id is Dromos, whatever else the source holds;
 * another id is another plugin, never named; no source at all is unnamed; any other source is Obsidian's
 * own code or the WebView's. The comparison ignores case.
 */
export function scriptOrigin(sourceURL: string, dromosId: string = DROMOS_PLUGIN_ID): ScriptOrigin {
	const source = sourceURL.trim().toLowerCase();
	if (source === '') return 'unnamed';
	const ids = [...source.matchAll(PLUGIN_ID)].map((match) => match[1]);
	if (ids.length === 0) return 'obsidian';
	return ids.includes(dromosId.toLowerCase()) ? 'dromos' : 'plugin';
}

/** Script time per origin, in ms. */
export interface ScriptTimes {
	readonly dromos: number;
	readonly obsidian: number;
	/** Every other plugin together. */
	readonly other: number;
	/** Scripts with no source. */
	readonly unnamed: number;
}

/** What `PerformanceObserver` reports for a long animation frame; only the fields the report uses. */
export interface RawLongAnimationFrame {
	readonly startTime: number;
	readonly duration: number;
	/** When the frame's style and layout work began; `0` when the engine does not say. */
	readonly styleAndLayoutStart: number;
	readonly scripts: readonly { readonly duration: number; readonly sourceURL: string }[];
}

/** One long animation frame, reduced to times: when it ran, its script time by origin and its style and layout time. */
export interface LongFrame {
	readonly startMs: number;
	readonly endMs: number;
	readonly scriptMs: ScriptTimes;
	readonly styleLayoutMs: number;
}

const finiteOrZero = (value: number): number => (Number.isFinite(value) && value > 0 ? value : 0);

export function longFrameOf(raw: RawLongAnimationFrame, dromosId: string = DROMOS_PLUGIN_ID): LongFrame {
	const times = { dromos: 0, obsidian: 0, other: 0, unnamed: 0 };
	for (const script of raw.scripts) {
		const origin = scriptOrigin(script.sourceURL, dromosId);
		times[origin === 'plugin' ? 'other' : origin] += finiteOrZero(script.duration);
	}
	const startMs = finiteOrZero(raw.startTime);
	const endMs = startMs + finiteOrZero(raw.duration);
	const styleLayoutMs = finiteOrZero(raw.styleAndLayoutStart) > 0 ? Math.max(0, endMs - raw.styleAndLayoutStart) : 0;
	return { startMs, endMs, scriptMs: times, styleLayoutMs };
}

/** The Dromos work that overlaps a slow frame, with the time it overlaps (perf S11). */
export interface DromosWorkInFrame {
	readonly name: DromosWorkName;
	readonly overlapMs: number;
}

/** What the long animation frame over a slow frame was blocked on: its own duration, split into script, style and layout, and the rest. */
export interface FrameBlock {
	/** The long animation frame's own duration: the time the main thread was blocked. */
	readonly blockedMs: number;
	readonly scriptMs: ScriptTimes;
	readonly styleLayoutMs: number;
	/** What no script or style and layout entry names: blocked time all the same. */
	readonly restMs: number;
}

/**
 * A slow frame: how long it took, how much of it the main thread was blocked (`blocked`, `null` when no long
 * animation frame covers it) and how much it was not (`notBlockedMs`, waiting on paint, decode or the GPU),
 * and the Dromos work that overlaps it.
 */
export interface SlowFrame {
	readonly durationMs: number;
	readonly notBlockedMs: number;
	readonly blocked: FrameBlock | null;
	readonly dromosWork: readonly DromosWorkInFrame[];
}

/** The slow frames of a window, or that the WebView cannot tell. */
export type SlowFrames = { readonly supported: false } | { readonly supported: true; readonly frames: readonly SlowFrame[] };

function dromosWorkIn(from: number, to: number, works: readonly DromosWork[]): DromosWorkInFrame[] {
	const inFrame: DromosWorkInFrame[] = [];
	for (const work of works) {
		const overlapMs = Math.min(to, work.startMs + work.durationMs) - Math.max(from, work.startMs);
		if (Number.isFinite(overlapMs) && overlapMs > 0) inFrame.push({ name: work.name, overlapMs });
	}
	return inFrame;
}

/**
 * The frames over {@link SLOW_FRAME_MS} among animation-frame timestamps (ms, ascending), slowest first and
 * at most {@link MAX_SLOW_FRAMES}, each with the long animation frame that overlaps its gap the most and the
 * Dromos work that overlaps it. A gap no long frame overlaps was not blocked on the main thread: it waited
 * on paint, decode or the GPU.
 */
export function attributeSlowFrames(timestamps: readonly number[], longFrames: readonly LongFrame[], works: readonly DromosWork[] = []): readonly SlowFrame[] {
	const usable = timestamps.filter((stamp) => Number.isFinite(stamp));
	const slow: SlowFrame[] = [];
	for (let i = 1; i < usable.length; i++) {
		const from = usable[i - 1] as number;
		const to = usable[i] as number;
		const durationMs = Math.max(0, to - from);
		if (durationMs <= SLOW_FRAME_MS) continue;
		const dromosWork = dromosWorkIn(from, to, works);
		let best: LongFrame | null = null;
		let bestOverlap = 0;
		for (const long of longFrames) {
			const overlap = Math.min(to, long.endMs) - Math.max(from, long.startMs);
			if (overlap > bestOverlap) {
				best = long;
				bestOverlap = overlap;
			}
		}
		if (best === null) {
			slow.push({ durationMs, notBlockedMs: durationMs, blocked: null, dromosWork });
			continue;
		}
		const blockedMs = Math.min(durationMs, best.endMs - best.startMs);
		const scripts = best.scriptMs.dromos + best.scriptMs.obsidian + best.scriptMs.other + best.scriptMs.unnamed;
		slow.push({ durationMs, notBlockedMs: durationMs - blockedMs, blocked: { blockedMs, scriptMs: best.scriptMs, styleLayoutMs: best.styleLayoutMs, restMs: Math.max(0, blockedMs - scripts - best.styleLayoutMs) }, dromosWork });
	}
	return slow.sort((a, b) => b.durationMs - a.durationMs).slice(0, MAX_SLOW_FRAMES);
}
