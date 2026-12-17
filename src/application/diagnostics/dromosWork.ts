import type { DromosWorkName, WorkReporter } from '../../ports';

/**
 * Starts timing one piece of Dromos's own work (perf S11); the function it returns ends it and records
 * the measure, once. Measuring never throws into the view: a recorder that refuses loses the measure.
 */
export function startWork(name: DromosWorkName, reporter: WorkReporter): () => void {
	let startMs = 0;
	try {
		startMs = reporter.now();
	} catch {
		// Measuring never breaks the view.
	}
	let ended = false;
	return () => {
		if (ended) return;
		ended = true;
		try {
			reporter.work({ name, startMs, durationMs: reporter.now() - startMs });
		} catch {
			// Measuring never breaks the view.
		}
	};
}

/**
 * Times the home's first render, from the start of its render to the end of its layout effects: `begin` is
 * called as the render starts, `end` when the layout effects have run. Only the first render is measured:
 * what comes after, and a second pass over the same render, add nothing.
 */
export function firstRenderTimer(reporter: WorkReporter): { begin(): void; end(): void } {
	let end: (() => void) | null = null;
	let started = false;
	return {
		begin: () => {
			if (started) return;
			started = true;
			end = startWork('home first render', reporter);
		},
		end: () => {
			end?.();
			end = null;
		},
	};
}

/** A Markdown render as the adapter has it: `settled` is called when Obsidian has finished drawing, or has failed to. */
export type SettledMarkdownRender<Host> = (host: Host, markdown: string, sourcePath: string, settled?: () => void) => () => void;

/** Wraps a Markdown render so each one Dromos asks Obsidian for is measured, from the call until it settles (perf S11). */
export function timedMarkdownRender<Host>(render: SettledMarkdownRender<Host>, reporter: WorkReporter): SettledMarkdownRender<Host> {
	return (host, markdown, sourcePath, settled) => {
		const end = startWork('markdown render', reporter);
		return render(host, markdown, sourcePath, () => {
			end();
			settled?.();
		});
	};
}
