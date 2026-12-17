import { longFrameOf, type LongFrame, type RawLongAnimationFrame } from '../../application/diagnostics/slowFrames';

/** A running observation of long animation frames. */
export interface LongFrameObservation {
	/** `false` where the WebView cannot report long animation frames: `stop` then returns nothing. */
	readonly supported: boolean;
	/** Ends the observation and returns the long frames seen since it began. Safe to call more than once. */
	stop(): readonly LongFrame[];
}

/** A window's own `PerformanceObserver`, which `Window` alone does not type: a pop-out has its own. */
interface ObserverWindow extends Window {
	readonly PerformanceObserver?: typeof PerformanceObserver;
}

const ENTRY_TYPE = 'long-animation-frame';

/**
 * Observes the window's long animation frames (perf S8) until `stop`. Each one is reduced on arrival to
 * times and who ran (this plugin, Obsidian or another plugin): no script URL, path or plugin name is kept.
 * It never throws: an engine without the entry type, or one that refuses it, reads as not supported.
 */
export function observeLongAnimationFrames(win: Window, pluginId: string): LongFrameObservation {
	const Observer = (win as ObserverWindow).PerformanceObserver;
	const unsupported: LongFrameObservation = { supported: false, stop: () => [] };
	if (typeof Observer !== 'function' || !Observer.supportedEntryTypes?.includes(ENTRY_TYPE)) return unsupported;
	const frames: LongFrame[] = [];
	const keep = (entries: readonly PerformanceEntry[]): void => {
		for (const entry of entries) frames.push(longFrameOf(entry as unknown as RawLongAnimationFrame, pluginId));
	};
	const observer = new Observer((list) => keep(list.getEntries()));
	try {
		observer.observe({ type: ENTRY_TYPE });
	} catch {
		return unsupported;
	}
	let stopped = false;
	return {
		supported: true,
		stop: () => {
			if (!stopped) {
				stopped = true;
				// Entries still queued are delivered here, before the observer stops.
				keep(observer.takeRecords());
				observer.disconnect();
			}
			return frames;
		},
	};
}
