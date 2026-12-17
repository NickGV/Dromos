/** How long the view has been open before the letter's text may be drawn ahead of its first unroll (perf S10). */
export const LETTER_IDLE_AFTER_MS = 3000;
/** The longest the idle callback may wait once asked for: after it the text is drawn anyway. */
export const LETTER_IDLE_TIMEOUT_MS = 2000;

/** What the letter needs of the window, so the decision can be tested without one. Each call returns the function that cancels it. */
export interface LetterScheduler {
	after(ms: number, run: () => void): () => void;
	idle(timeoutMs: number, run: () => void): () => void;
}

/**
 * Draws the letter's text ahead of its first unroll: `show` runs once the view has been open
 * {@link LETTER_IDLE_AFTER_MS} and the window is idle (perf S10). Whichever of that and the first unroll
 * comes first wins; `show` must be safe to run after the unroll. The function it returns cancels whatever is
 * still pending, so leaving the view runs nothing.
 */
export function scheduleLetterText(scheduler: LetterScheduler, show: () => void): () => void {
	let cancelIdle: (() => void) | null = null;
	const cancelAfter = scheduler.after(LETTER_IDLE_AFTER_MS, () => {
		cancelIdle = scheduler.idle(LETTER_IDLE_TIMEOUT_MS, show);
	});
	return () => {
		cancelAfter();
		cancelIdle?.();
	};
}

/** A window's idle callbacks as they may really be: absent in some WebViews (Safari, so iOS), though `Window` types them as present. */
type IdleWindow = Partial<Pick<Window, 'requestIdleCallback' | 'cancelIdleCallback'>>;

/** The scheduler of `win`, the view's own window: `requestIdleCallback` with a timeout, or its `setTimeout` where there is none. */
export function windowScheduler(win: Window): LetterScheduler {
	const idleWindow = win as unknown as IdleWindow;
	return {
		after: (ms, run) => {
			const id = win.setTimeout(run, ms);
			return () => win.clearTimeout(id);
		},
		idle: (timeoutMs, run) => {
			if (typeof idleWindow.requestIdleCallback !== 'function') {
				const id = win.setTimeout(run, timeoutMs);
				return () => win.clearTimeout(id);
			}
			const id = idleWindow.requestIdleCallback(run, { timeout: timeoutMs });
			return () => idleWindow.cancelIdleCallback?.(id);
		},
	};
}
