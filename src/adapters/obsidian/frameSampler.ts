/**
 * Collects `requestAnimationFrame` timestamps (ms) from `win` for `durationMs`, then resolves with them.
 * `win` is the window the view lives in, so a pop-out is measured on its own frames. The frame request is
 * cancelled on completion; aborting `signal` stops early and resolves with what was sampled so far.
 * Nothing runs when no frame arrives (a hidden window), so it never costs anything while idle.
 */
export function sampleFrames(win: Window, durationMs: number, signal?: AbortSignal): Promise<number[]> {
	return new Promise((resolve) => {
		const stamps: number[] = [];
		let handle: number | null = null;

		const finish = (): void => {
			if (handle !== null) win.cancelAnimationFrame(handle);
			handle = null;
			signal?.removeEventListener('abort', finish);
			resolve(stamps);
		};
		const step = (stamp: number): void => {
			handle = null;
			stamps.push(stamp);
			if (stamp - (stamps[0] as number) >= durationMs) finish();
			else handle = win.requestAnimationFrame(step);
		};

		if (signal?.aborted) return finish();
		signal?.addEventListener('abort', finish, { once: true });
		handle = win.requestAnimationFrame(step);
	});
}
