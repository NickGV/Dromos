import { watchSight, type SightObserver } from '../atoms/landscape/sight';

/** The timers `startClockTick` runs on: the view's own window, or fakes in the tests. */
export interface ClockTimers {
	readonly setInterval: (handler: () => void, ms: number) => number;
	readonly clearInterval: (id: number) => void;
}

export interface ClockTickOptions {
	/** The element whose visibility decides whether the clock runs: the view's frame. */
	readonly target: Element;
	readonly tick: () => void;
	readonly periodMs?: number;
	readonly timers?: ClockTimers;
	readonly Observer?: SightObserver;
}

/** Re-render period that keeps "Sincronizado hace N min" current. Local only: it sends no request. */
export const CLOCK_TICK_MS = 30_000;

/**
 * Ticks every `periodMs` while `target` is in sight, and holds still while it is not: a hidden tab or a
 * view scrolled away has nobody to read the time, and each tick draws the home again (perf S5). When it
 * shows again it ticks at once, so the time is current before the first look, then goes on. It watches
 * with the target's own window, as the scene does; where there is no IntersectionObserver (server
 * rendering, the tests) nothing says it is out of sight, so it keeps ticking. Returns the stop function.
 */
export function startClockTick({ target, tick, periodMs = CLOCK_TICK_MS, timers = timersOf(target), Observer }: ClockTickOptions): () => void {
	let id: number | null = null;
	const start = (): void => {
		id ??= timers.setInterval(tick, periodMs);
	};
	const stop = (): void => {
		if (id === null) return;
		timers.clearInterval(id);
		id = null;
	};
	start();
	const unwatch = watchSight(
		target,
		(inSight) => {
			if (!inSight) return stop();
			if (id !== null) return;
			tick();
			start();
		},
		Observer ?? target.ownerDocument?.defaultView?.IntersectionObserver,
	);
	return () => {
		unwatch();
		stop();
	};
}

function timersOf(target: Element): ClockTimers {
	const view = target.ownerDocument?.defaultView ?? window;
	return { setInterval: (handler, ms) => view.setInterval(handler, ms), clearInterval: (id) => view.clearInterval(id) };
}
