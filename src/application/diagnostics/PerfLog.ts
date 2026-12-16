import type { Clock, DeviceStore } from '../../ports';
import type { FrameStats } from './frameStats';

/** One run of a use case from the view. */
export interface SpanEntry {
	readonly at: string;
	readonly name: string;
	readonly ms: number;
	readonly ok: boolean;
}

/** One Habitica request: never its headers, body or credentials. */
export interface RequestEntry {
	readonly at: string;
	readonly method: string;
	/** The path relative to the API base, ids replaced by `:id`. */
	readonly endpoint: string;
	readonly status: number | 'failed';
	readonly ms: number;
}

export type ViewEvent =
	| { readonly at: string; readonly kind: 'opened' | 'closed' }
	| ({ readonly at: string; readonly kind: 'frames' } & FrameStats);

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
/** The device-store key of the persisted plugin loads. */
export const LOADS_KEY = 'perf.loads';

/** A duration the report can print: finite and never negative. */
function safeMs(ms: number): number {
	return Number.isFinite(ms) && ms > 0 ? ms : 0;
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
export class PerfLog {
	private readonly spans: SpanEntry[] = [];
	private readonly requests: RequestEntry[] = [];
	private readonly viewEvents: ViewEvent[] = [];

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

	viewOpened(): void {
		push(this.viewEvents, { at: this.stamp(), kind: 'opened' }, MAX_VIEW_EVENTS);
	}

	viewClosed(): void {
		push(this.viewEvents, { at: this.stamp(), kind: 'closed' }, MAX_VIEW_EVENTS);
	}

	viewFrames(stats: FrameStats): void {
		const { frames, slow, worstMs } = stats;
		push(this.viewEvents, { at: this.stamp(), kind: 'frames', frames: safeMs(frames), slow: safeMs(slow), worstMs: safeMs(worstMs) }, MAX_VIEW_EVENTS);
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
			viewEvents: this.viewEvents.map((entry) => ({ ...entry })),
			loads: this.readLoads(),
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
