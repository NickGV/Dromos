import { SLOW_FRAME_MS } from './frameStats';

/**
 * Where a slow frame's time went (perf S8). The types hold milliseconds and who ran, never a script URL,
 * a path or the name of another plugin: the origin of a script is reduced to one of three values before
 * anything is kept.
 */

/** Who ran a script: this plugin, Obsidian itself (or the WebView), or any other plugin, never named. */
export type ScriptOrigin = 'dromos' | 'obsidian' | 'plugin';

/** The id of this plugin, as Obsidian names it in a script's source. */
export const DROMOS_PLUGIN_ID = 'dromos';

/** The most slow frames the report attributes. */
export const MAX_SLOW_FRAMES = 10;

const PLUGIN_SOURCE = /^plugin:(.+)$/;
const PLUGIN_FOLDER = /[\\/]plugins[\\/]([^\\/]+)[\\/]/;

/**
 * Who a script belongs to, from its `sourceURL`. Obsidian runs a plugin's code under `plugin:<id>`, and the
 * file's own URL holds `/plugins/<id>/`: either names the plugin. Anything else, or no source at all, is
 * Obsidian's own code or the WebView's. Only this plugin's id is ever matched by name.
 */
export function scriptOrigin(sourceURL: string, dromosId: string = DROMOS_PLUGIN_ID): ScriptOrigin {
	const source = sourceURL.trim().toLowerCase();
	const id = PLUGIN_SOURCE.exec(source)?.[1] ?? PLUGIN_FOLDER.exec(source)?.[1];
	if (id === undefined) return 'obsidian';
	return id === dromosId.toLowerCase() ? 'dromos' : 'plugin';
}

/** Script time per origin, in ms. */
export interface ScriptTimes {
	readonly dromos: number;
	readonly obsidian: number;
	/** Every other plugin together. */
	readonly other: number;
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
	const times = { dromos: 0, obsidian: 0, other: 0 };
	for (const script of raw.scripts) {
		const origin = scriptOrigin(script.sourceURL, dromosId);
		times[origin === 'plugin' ? 'other' : origin] += finiteOrZero(script.duration);
	}
	const startMs = finiteOrZero(raw.startTime);
	const endMs = startMs + finiteOrZero(raw.duration);
	const styleLayoutMs = finiteOrZero(raw.styleAndLayoutStart) > 0 ? Math.max(0, endMs - raw.styleAndLayoutStart) : 0;
	return { startMs, endMs, scriptMs: times, styleLayoutMs };
}

/** A slow frame: how long it took, and what the main thread did in it, `null` when it did not block. */
export interface SlowFrame {
	readonly durationMs: number;
	readonly blocked: { readonly scriptMs: ScriptTimes; readonly styleLayoutMs: number; readonly restMs: number } | null;
}

/** The slow frames of a window, or that the WebView cannot tell. */
export type SlowFrames = { readonly supported: false } | { readonly supported: true; readonly frames: readonly SlowFrame[] };

/**
 * The frames over {@link SLOW_FRAME_MS} among animation-frame timestamps (ms, ascending), slowest first and
 * at most {@link MAX_SLOW_FRAMES}, each with the long animation frame that overlaps its gap the most. A gap
 * no long frame overlaps was not blocked on the main thread: it waited on paint, decode or the GPU.
 */
export function attributeSlowFrames(timestamps: readonly number[], longFrames: readonly LongFrame[]): readonly SlowFrame[] {
	const usable = timestamps.filter((stamp) => Number.isFinite(stamp));
	const slow: SlowFrame[] = [];
	for (let i = 1; i < usable.length; i++) {
		const from = usable[i - 1] as number;
		const to = usable[i] as number;
		const durationMs = Math.max(0, to - from);
		if (durationMs <= SLOW_FRAME_MS) continue;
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
			slow.push({ durationMs, blocked: null });
			continue;
		}
		const scripts = best.scriptMs.dromos + best.scriptMs.obsidian + best.scriptMs.other;
		slow.push({ durationMs, blocked: { scriptMs: best.scriptMs, styleLayoutMs: best.styleLayoutMs, restMs: Math.max(0, durationMs - scripts - best.styleLayoutMs) } });
	}
	return slow.sort((a, b) => b.durationMs - a.durationMs).slice(0, MAX_SLOW_FRAMES);
}
