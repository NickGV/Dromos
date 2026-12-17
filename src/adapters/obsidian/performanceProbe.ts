import { apiVersion, Platform } from 'obsidian';
import { planArtDecodes } from '../../application/diagnostics/artPlan';
import { frameStats } from '../../application/diagnostics/frameStats';
import type { ArtImageOutcome, ArtImageResult, ArtProbe, DeviceProbe, FramesProbe, LongTaskStats, ProbeProgress, ProbeResults, Reading, VaultReadResult, VideoFileResult, VideoProbe, ViewVisibility } from '../../application/diagnostics/probeResults';
import type { Painting, PaintingShown } from '../../ports';
import { sampleFrames } from './frameSampler';

/** One timed read of the vault, built by the composition from the repositories the plugin already has. */
export interface VaultReadProbe {
	readonly name: string;
	/** Resolves with what it found; `count` is `null` when the read has no count to give. */
	readonly run: () => Promise<{ readonly count: number | null; readonly unreadable?: number }>;
}

export interface PerformanceProbeDeps {
	readonly pluginVersion: string;
	/** The art folder's files, from the same source the scenes read. */
	readonly paintings: () => readonly Painting[];
	/** What the scenes painted since the plugin loaded (perf S8): the only paintings the Art probe decodes. */
	readonly paintingsShown: () => readonly PaintingShown[];
	readonly vaultReads: readonly VaultReadProbe[];
	/** Whether the Dromos view is open, and on screen right now. */
	readonly viewVisibility: () => ViewVisibility;
}

export const FRAME_SAMPLE_MS = 5000;
export const IMAGE_TIMEOUT_MS = 10_000;
export const VIDEO_TIMEOUT_MS = 5000;

const VIDEO_FILE = /\.webm$/i;

/** A window's own constructors, which `Window` alone does not type: a pop-out has its own. */
interface DomWindow extends Window {
	readonly PerformanceObserver: typeof PerformanceObserver;
	readonly Image: typeof Image;
}

/** Browser extras some engines expose and the DOM typings do not know. */
interface EngineExtras {
	readonly performance: { readonly memory?: { readonly usedJSHeapSize?: number; readonly totalJSHeapSize?: number; readonly jsHeapSizeLimit?: number } };
	readonly navigator: { readonly deviceMemory?: number; readonly hardwareConcurrency?: number };
}

const NOT_SUPPORTED = { ok: false, reason: 'not supported' } as const;

function failed(): { readonly ok: false; readonly reason: string } {
	return { ok: false, reason: 'failed' };
}

function positive(value: unknown): value is number {
	return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function readDevice(win: Window, pluginVersion: string): DeviceProbe {
	const extras = win as unknown as EngineExtras;
	const { hardwareConcurrency, deviceMemory } = extras.navigator;
	const memory = extras.performance.memory;
	return {
		obsidianApiVersion: apiVersion,
		pluginVersion,
		platform: { desktopApp: Platform.isDesktopApp, mobileApp: Platform.isMobileApp, phone: Platform.isPhone, tablet: Platform.isTablet, ios: Platform.isIosApp, android: Platform.isAndroidApp },
		viewport: { width: win.innerWidth, height: win.innerHeight },
		devicePixelRatio: win.devicePixelRatio,
		hardwareConcurrency: positive(hardwareConcurrency) ? { ok: true, value: hardwareConcurrency } : NOT_SUPPORTED,
		deviceMemoryGb: positive(deviceMemory) ? { ok: true, value: deviceMemory } : NOT_SUPPORTED,
		heap: memory && positive(memory.usedJSHeapSize) ? { ok: true, value: { usedBytes: memory.usedJSHeapSize, totalBytes: memory.totalJSHeapSize ?? 0, limitBytes: memory.jsHeapSizeLimit ?? 0 } } : NOT_SUPPORTED,
	};
}

/** Observes long tasks while `during` runs; "not supported" where the engine cannot report them. */
async function withLongTasks<T>(win: Window, during: () => Promise<T>): Promise<{ readonly result: T; readonly longTasks: Reading<LongTaskStats> }> {
	const Observer = (win as DomWindow).PerformanceObserver;
	const supported = typeof Observer === 'function' && Observer.supportedEntryTypes.includes('longtask');
	if (!supported) return { result: await during(), longTasks: NOT_SUPPORTED };
	const durations: number[] = [];
	const observer = new Observer((list) => {
		for (const entry of list.getEntries()) durations.push(entry.duration);
	});
	try {
		observer.observe({ entryTypes: ['longtask'] });
	} catch {
		return { result: await during(), longTasks: NOT_SUPPORTED };
	}
	try {
		const result = await during();
		// Entries still queued are delivered here, before the observer stops.
		for (const entry of observer.takeRecords()) durations.push(entry.duration);
		return { result, longTasks: { ok: true, value: { count: durations.length, totalMs: durations.reduce((sum, ms) => sum + ms, 0), worstMs: durations.length === 0 ? 0 : Math.max(...durations) } } };
	} finally {
		observer.disconnect();
	}
}

async function readFrames(win: Window, view: () => ViewVisibility, signal: AbortSignal): Promise<FramesProbe> {
	const before = view();
	const { result: stamps, longTasks } = await withLongTasks(win, () => sampleFrames(win, FRAME_SAMPLE_MS, signal));
	const after = view();
	const visibility: ViewVisibility = before === 'not open' || after === 'not open' ? 'not open' : before === 'visible' && after === 'visible' ? 'visible' : 'hidden';
	return { ...frameStats(stamps), longTasks, view: visibility };
}

async function readVault(deps: PerformanceProbeDeps, report: (progress: ProbeProgress) => void, signal: AbortSignal): Promise<VaultReadResult[]> {
	const results: VaultReadResult[] = [];
	for (const [index, read] of deps.vaultReads.entries()) {
		if (signal.aborted) break;
		report({ step: 'vault', done: index + 1, total: deps.vaultReads.length });
		const started = performance.now();
		try {
			const found = await read.run();
			results.push({ name: read.name, ms: performance.now() - started, outcome: { ok: true, count: found.count, ...(found.unreadable === undefined ? {} : { unreadable: found.unreadable }) } });
		} catch {
			results.push({ name: read.name, ms: performance.now() - started, outcome: { ok: false } });
		}
	}
	return results;
}

/** Resolves `'timeout'` when `work` has not settled after `ms`; the timer never outlives the call. */
function withTimeout<T>(win: Window, ms: number, work: Promise<T>): Promise<T | 'timeout'> {
	return new Promise((resolve, reject) => {
		const timer = win.setTimeout(() => resolve('timeout'), ms);
		work.then(
			(value) => {
				win.clearTimeout(timer);
				resolve(value);
			},
			(error: unknown) => {
				win.clearTimeout(timer);
				reject(error instanceof Error ? error : new Error('probe failed'));
			},
		);
	});
}

async function decodeImage(win: Window, painting: Painting): Promise<ArtImageOutcome> {
	const image = new (win as DomWindow).Image();
	try {
		const started = performance.now();
		image.src = painting.url;
		const outcome = await withTimeout(win, IMAGE_TIMEOUT_MS, image.decode());
		if (outcome === 'timeout') return { kind: 'timeout' };
		return { kind: 'decoded', width: image.naturalWidth, height: image.naturalHeight, decodeMs: performance.now() - started };
	} catch {
		return { kind: 'failed' };
	} finally {
		// Release the decoded bitmap: the probe must not leave the memory it measures behind.
		image.removeAttribute('src');
	}
}

async function readArt(win: Window, deps: PerformanceProbeDeps, report: (progress: ProbeProgress) => void, signal: AbortSignal): Promise<ArtProbe> {
	const { targets, notDecoded } = planArtDecodes(deps.paintingsShown(), deps.paintings());
	const images: ArtImageResult[] = [];
	for (const [index, target] of targets.entries()) {
		if (signal.aborted) break;
		report({ step: 'art', done: index + 1, total: targets.length });
		const outcome: ArtImageOutcome = target.url === null ? { kind: 'failed' } : await decodeImage(win, { name: target.shown.file, url: target.url });
		images.push({ ...target.shown, outcome });
	}
	return { images, notDecoded };
}

function loadVideo(win: Window, painting: Painting): Promise<VideoFileResult> {
	return new Promise((resolve) => {
		const video = win.document.createElement('video');
		const started = performance.now();
		let timer = 0;
		const done = (outcome: VideoFileResult['outcome']): void => {
			win.clearTimeout(timer);
			video.removeEventListener('loadeddata', onLoaded);
			video.removeEventListener('error', onError);
			const ms = performance.now() - started;
			video.removeAttribute('src');
			video.load();
			resolve({ name: painting.name, outcome, ms });
		};
		const onLoaded = (): void => done('loaded');
		const onError = (): void => done('error');
		video.muted = true;
		video.playsInline = true;
		video.preload = 'auto';
		video.addEventListener('loadeddata', onLoaded);
		video.addEventListener('error', onError);
		timer = win.setTimeout(() => done('timeout'), VIDEO_TIMEOUT_MS);
		video.src = painting.url;
	});
}

async function readVideo(win: Window, deps: PerformanceProbeDeps): Promise<VideoProbe> {
	const probe = win.document.createElement('video');
	const first = deps.paintings().find((painting) => VIDEO_FILE.test(painting.name));
	return {
		vp9: probe.canPlayType('video/webm; codecs="vp9"'),
		vp8: probe.canPlayType('video/webm; codecs="vp8"'),
		file: first ? await loadVideo(win, first) : null,
	};
}

async function attempt<T>(signal: AbortSignal, work: () => Promise<T>): Promise<Reading<T>> {
	if (signal.aborted) return failed();
	try {
		return { ok: true, value: await work() };
	} catch {
		return failed();
	}
}

/**
 * Runs the on-demand probes of the performance report (perf-diagnostics S3), in this order so the frame
 * sample sees the idle scene before the heavy work: device, frames, vault reads, art, video. Each one
 * that throws reads `failed`. Nothing here sends a request to Habitica. `win` is the window the report
 * is shown in; aborting `signal` stops the rest.
 */
export async function runPerformanceProbes(win: Window, deps: PerformanceProbeDeps, report: (progress: ProbeProgress) => void, signal: AbortSignal): Promise<ProbeResults> {
	report({ step: 'device' });
	const device = await attempt(signal, () => Promise.resolve(readDevice(win, deps.pluginVersion)));
	report({ step: 'frames' });
	const frames = await attempt(signal, () => readFrames(win, deps.viewVisibility, signal));
	const vaultReads = await attempt(signal, () => readVault(deps, report, signal));
	const art = await attempt(signal, () => readArt(win, deps, report, signal));
	report({ step: 'video' });
	const video = await attempt(signal, () => readVideo(win, deps));
	return { device, frames, vaultReads, art, video };
}
