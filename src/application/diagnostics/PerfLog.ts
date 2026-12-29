import type { Clock, DeviceStore, DromosWork, PaintingReporter, PaintingShown, WorkReporter } from '../../ports';
import type { FrameStats } from './frameStats';
import type { SlowFrames } from './slowFrames';

/** One run of a use case from the view. */
export interface SpanEntry {
	readonly at: string;
	readonly name: string;
	readonly ms: number;
	readonly ok: boolean;
}

/** One request to the server: never its headers, body or credentials. */
export interface RequestEntry {
	readonly at: string;
	readonly method: string;
	/** The path relative to the API base, ids replaced by `:id`. */
	readonly endpoint: string;
	readonly status: number | 'failed';
	readonly ms: number;
}

/** How Obsidian was doing when the view opened (perf S8): how long its window had been running, and whether the workspace layout was ready. */
export interface ViewStartup {
	/** Seconds the window had been running, from `performance.now()`. */
	readonly sinceStartSeconds: number;
	readonly layoutReady: boolean;
}

export type ViewEvent =
	| ({ readonly at: string; readonly kind: 'opened' } & ViewStartup)
	| { readonly at: string; readonly kind: 'closed' }
	| ({ readonly at: string; readonly kind: 'frames' } & FrameStats & {
			readonly slowFrames: SlowFrames;
			/** Dromos's own work in the window, each start counted from the opening (perf S11). */
			readonly works: readonly DromosWork[];
	  });

/** One start of the plugin, kept on the device. */
export interface LoadEntry {
	readonly at: string;
	readonly ms: number;
}

export interface PerfSnapshot {
	readonly spans: readonly SpanEntry[];
	readonly requests: readonly RequestEntry[];
	readonly viewEvents: readonly ViewEvent[];
	readonly loads: readonly LoadEntry[];
	/** What each scene painted since the plugin loaded, one entry per scene and theme, the latest one. */
	readonly paintings: readonly PaintingShown[];
}

export interface PerfLogDeps {
	/** Monotonic milliseconds, such as `performance.now()`. */
	readonly now: () => number;
	/** Wall-clock source for each entry's `at`. */
	readonly clock: Clock;
	/** Where the last plugin loads live, on this device only. */
	readonly store: DeviceStore;
}

export const MAX_SPANS = 50;
export const MAX_REQUESTS = 60;
export const MAX_VIEW_EVENTS = 20;
export const MAX_LOADS = 10;
export const MAX_PAINTINGS = 40;
export const MAX_WORKS = 40;
/** The device-store key of the persisted plugin loads. */
export const LOADS_KEY = 'perf.loads';

/** A duration the report can print: finite and never negative. */
function safeMs(ms: number): number {
	return Number.isFinite(ms) && ms > 0 ? ms : 0;
}

/** The last segment of a path or URL, without its query or fragment: all the report ever shows of a file's place. */
function fileNameOnly(file: string): string {
	return (file.split(/[?#]/)[0] ?? '').split(/[\\/]/).pop() ?? '';
}

function copyWork(work: DromosWork): DromosWork {
	return { name: work.name, startMs: safeMs(work.startMs), durationMs: safeMs(work.durationMs) };
}

function push<T>(buffer: T[], entry: T, cap: number): void {
	buffer.push(entry);
	if (buffer.length > cap) buffer.splice(0, buffer.length - cap);
}

function isLoadEntry(value: unknown): value is LoadEntry {
	if (typeof value !== 'object' || value === null) return false;
	const { at, ms } = value as Record<string, unknown>;
	return typeof at === 'string' && typeof ms === 'number' && Number.isFinite(ms);
}

/**
 * In-memory recorder of how Dromos behaves on this device: small ring buffers, no timers and no work
 * while idle. Only the plugin loads are persisted, through the device store, so the report can tell
 * whether the app was relaunched. It never records credentials, note titles or paths.
 */
export class PerfLog implements PaintingReporter, WorkReporter {
	private readonly spans: SpanEntry[] = [];
	private readonly paintings = new Map<string, PaintingShown>();
	private readonly requests: RequestEntry[] = [];
	private readonly viewEvents: ViewEvent[] = [];
	private readonly workDone: DromosWork[] = [];

	constructor(private readonly deps: PerfLogDeps) {}

	/** The monotonic clock the log was given, for callers that time something themselves. */
	now(): number {
		return this.deps.now();
	}

	span(name: string, ms: number, ok: boolean): void {
		push(this.spans, { at: this.stamp(), name, ms: safeMs(ms), ok }, MAX_SPANS);
	}

	request(entry: { readonly method: string; readonly endpoint: string; readonly status: number | 'failed'; readonly ms: number }): void {
		push(this.requests, { at: this.stamp(), method: entry.method, endpoint: entry.endpoint, status: entry.status, ms: safeMs(entry.ms) }, MAX_REQUESTS);
	}

	viewOpened(startup: ViewStartup): void {
		push(this.viewEvents, { at: this.stamp(), kind: 'opened', sinceStartSeconds: safeMs(startup.sinceStartSeconds), layoutReady: startup.layoutReady }, MAX_VIEW_EVENTS);
	}

	viewClosed(): void {
		push(this.viewEvents, { at: this.stamp(), kind: 'closed' }, MAX_VIEW_EVENTS);
	}

	/** The first seconds after the view opened: its frames, the slow ones attributed, and Dromos's own work in them (start counted from the opening). */
	viewFrames(stats: FrameStats, slowFrames: SlowFrames, works: readonly DromosWork[] = []): void {
		const { frames, slow, worstMs } = stats;
		const measured = works.map(copyWork);
		push(this.viewEvents, { at: this.stamp(), kind: 'frames', frames: safeMs(frames), slow: safeMs(slow), worstMs: safeMs(worstMs), slowFrames, works: measured }, MAX_VIEW_EVENTS);
	}

	/** Keeps one measure of Dromos's own work (perf S11): which, when it started and how long it took. */
	work(entry: DromosWork): void {
		push(this.workDone, copyWork(entry), MAX_WORKS);
	}

	/** Copies of the measures of Dromos's own work, oldest first, on the clock of {@link now}. */
	works(): readonly DromosWork[] {
		return this.workDone.map(copyWork);
	}

	/** Keeps the latest painting of each scene and theme, by file name only: a path or a URL is cut down to its last segment. */
	paintingShown(entry: PaintingShown): void {
		const key = `${entry.scene}|${entry.theme}`;
		if (!this.paintings.has(key) && this.paintings.size >= MAX_PAINTINGS) return;
		const { width, height, ratio } = entry.box;
		this.paintings.set(key, {
			scene: entry.scene,
			theme: entry.theme,
			file: fileNameOnly(entry.file),
			box: { width: safeMs(width), height: safeMs(height), ratio: safeMs(ratio) },
			pixelsNeeded: entry.pixelsNeeded === null ? null : safeMs(entry.pixelsNeeded),
		});
	}

	/** Keeps this load among the last {@link MAX_LOADS} on the device. Never throws. */
	pluginLoaded(ms: number): void {
		const loads = [...this.readLoads(), { at: this.stamp(), ms: safeMs(ms) }].slice(-MAX_LOADS);
		try {
			this.deps.store.write(LOADS_KEY, loads);
		} catch {
			// The device store refused: the report just shows fewer loads.
		}
	}

	/** Copies of everything recorded; changing them never changes the log. */
	snapshot(): PerfSnapshot {
		return {
			spans: this.spans.map((entry) => ({ ...entry })),
			requests: this.requests.map((entry) => ({ ...entry })),
			viewEvents: this.viewEvents.map((entry) => (entry.kind === 'frames' ? { ...entry, works: entry.works.map(copyWork) } : { ...entry })),
			loads: this.readLoads(),
			paintings: [...this.paintings.values()].map((entry) => ({ ...entry, box: { ...entry.box } })),
		};
	}

	private readLoads(): LoadEntry[] {
		try {
			const stored = this.deps.store.read(LOADS_KEY);
			if (!Array.isArray(stored)) return [];
			return (stored as unknown[]).filter(isLoadEntry).map(({ at, ms }) => ({ at, ms: safeMs(ms) })).slice(-MAX_LOADS);
		} catch {
			return [];
		}
	}

	private stamp(): string {
		return this.deps.clock.now().toISOString();
	}
}
