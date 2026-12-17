/** The pieces of Dromos's own work the performance report measures (perf S11). */
export type DromosWorkName = 'home first render' | 'markdown render';

/** One measure of Dromos's own work: what it was, when it started and how long it took, on the monotonic clock of {@link WorkReporter.now}. */
export interface DromosWork {
	readonly name: DromosWorkName;
	readonly startMs: number;
	readonly durationMs: number;
}

/** Told how long Dromos's own work took, so the performance report can say how much of a slow frame was ours. */
export interface WorkReporter {
	/** Monotonic milliseconds, the clock of the frames: `performance.now()`. */
	now(): number;
	work(entry: DromosWork): void;
}
