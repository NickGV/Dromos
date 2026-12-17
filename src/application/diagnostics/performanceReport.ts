import type { DromosWork } from '../../ports';
import type { PerfSnapshot, RequestEntry, SpanEntry, ViewEvent } from './PerfLog';
import { SLOW_FRAME_MS } from './frameStats';
import type { FrameBlock, SlowFrame, SlowFrames } from './slowFrames';
import type { ArtImageResult, ArtProbe, DeviceProbe, FramesProbe, ProbeResults, Reading, VaultReadResult, VideoProbe, ViewVisibility } from './probeResults';

export interface PerformanceReportInput {
	/** When the report was made, as an ISO instant. */
	readonly generatedAt: string;
	readonly perf: PerfSnapshot;
	readonly probes: ProbeResults;
}

const SECTION_ORDER = ['Device', 'Plugin loads', 'View', 'Use cases', 'Habitica requests', 'Frames', 'Vault reads', 'Art', 'Video'] as const;

/** Whole milliseconds; a number that is not finite reads "n/a", never `NaN`. */
function whole(value: number): string {
	return Number.isFinite(value) ? String(Math.round(value)) : 'n/a';
}

function ms(value: number): string {
	return `${whole(value)} ms`;
}

/** Megabytes (1 MB = 1e6 bytes) with one decimal. */
function mb(bytes: number): string {
	return Number.isFinite(bytes) ? (bytes / 1e6).toFixed(1) : 'n/a';
}

const yesNo = (flag: boolean): string => (flag ? 'yes' : 'no');

function plural(count: number, one: string, other: string): string {
	return `${whole(count)} ${count === 1 ? one : other}`;
}

function median(values: readonly number[]): number {
	const sorted = values.filter((value) => Number.isFinite(value)).sort((a, b) => a - b);
	if (sorted.length === 0) return Number.NaN;
	const middle = Math.floor(sorted.length / 2);
	return sorted.length % 2 === 1 ? (sorted[middle] as number) : ((sorted[middle - 1] as number) + (sorted[middle] as number)) / 2;
}

function max(values: readonly number[]): number {
	const finite = values.filter((value) => Number.isFinite(value));
	return finite.length === 0 ? Number.NaN : Math.max(...finite);
}

function whenOk<T>(reading: Reading<T>, lines: (value: T) => string[]): string[] {
	return reading.ok ? lines(reading.value) : [`- ${reading.reason}`];
}

function readingText<T>(label: string, reading: Reading<T>, show: (value: T) => string): string {
	return `- ${label}: ${reading.ok ? show(reading.value) : reading.reason}`;
}

function deviceLines(device: DeviceProbe): string[] {
	const { platform, viewport } = device;
	return [
		`- Obsidian API: ${device.obsidianApiVersion}`,
		`- Dromos: ${device.pluginVersion}`,
		`- Platform: desktop app ${yesNo(platform.desktopApp)}, mobile app ${yesNo(platform.mobileApp)}, phone ${yesNo(platform.phone)}, tablet ${yesNo(platform.tablet)}, iOS ${yesNo(platform.ios)}, Android ${yesNo(platform.android)}`,
		`- Viewport: ${whole(viewport.width)} × ${whole(viewport.height)} px`,
		`- Pixel ratio: ${Number.isFinite(device.devicePixelRatio) ? String(device.devicePixelRatio) : 'n/a'}`,
		readingText('CPU threads', device.hardwareConcurrency, (value) => whole(value)),
		readingText('Device memory', device.deviceMemoryGb, (value) => `${whole(value)} GB`),
		readingText('Heap', device.heap, (heap) => `${mb(heap.usedBytes)} MB used, ${mb(heap.totalBytes)} MB allocated, ${mb(heap.limitBytes)} MB limit`),
	];
}

function loadLines(loads: PerfSnapshot['loads']): string[] {
	if (loads.length === 0) return ['- no loads recorded'];
	return loads.map((load) => `- ${load.at}: ${ms(load.ms)}`);
}

function viewLines(events: readonly ViewEvent[]): string[] {
	if (events.length === 0) return ['- view not open: no opening recorded since the plugin loaded'];
	const opened = events.filter((event) => event.kind === 'opened').length;
	const closed = events.filter((event) => event.kind === 'closed').length;
	const lines = [`- Events: opened ${opened}, closed ${closed}`];
	for (const event of events) {
		if (event.kind === 'frames') {
			lines.push(`- ${event.at}: first seconds after opening: ${plural(event.frames, 'frame', 'frames')}, ${whole(event.slow)} over ${SLOW_FRAME_MS} ms, slowest ${ms(event.worstMs)}`, ...slowFrameLines(event.slowFrames), ...workLines(event.works));
		} else if (event.kind === 'opened') {
			const state = event.layoutReady ? 'workspace layout ready' : 'workspace layout not ready, Obsidian was still starting';
			lines.push(`- ${event.at}: opened, Obsidian had been running ${whole(event.sinceStartSeconds)} s, ${state}`);
		} else lines.push(`- ${event.at}: ${event.kind}`);
	}
	return lines;
}

function blockText(block: FrameBlock): string {
	const { scriptMs } = block;
	const scripts = scriptMs.dromos + scriptMs.obsidian + scriptMs.other + scriptMs.unnamed;
	const split = `script ${ms(scripts)}: Dromos ${ms(scriptMs.dromos)}, Obsidian ${ms(scriptMs.obsidian)}, other plugins ${ms(scriptMs.other)}, unnamed ${ms(scriptMs.unnamed)}; style and layout ${ms(block.styleLayoutMs)}; rest ${ms(block.restMs)}`;
	return `blocked ${ms(block.blockedMs)} (${split})`;
}

function slowFrameText(frame: SlowFrame): string {
	const own = frame.dromosWork.length === 0 ? '' : `; Dromos work in it: ${frame.dromosWork.map((work) => `${work.name} ${ms(work.overlapMs)}`).join(', ')}`;
	if (frame.blocked === null) return `  - ${ms(frame.durationMs)}: not blocked on the main thread (paint, decode or GPU)${own}`;
	return `  - ${ms(frame.durationMs)}: ${blockText(frame.blocked)}, not blocked ${ms(frame.notBlockedMs)}${own}`;
}

function slowFrameLines(slowFrames: SlowFrames): string[] {
	if (!slowFrames.supported) return ['  - slow frames not attributed: the WebView does not support long animation frames'];
	return slowFrames.frames.map(slowFrameText);
}

/** Dromos's own measures of the open, each with where it started and how long it took (perf S11). */
function workLines(works: readonly DromosWork[]): string[] {
	return works.map((work) => `  - Dromos work: ${work.name}, started ${ms(work.startMs)} after opening, took ${ms(work.durationMs)}`);
}

function spanLines(spans: readonly SpanEntry[]): string[] {
	if (spans.length === 0) return ['- no use case ran yet'];
	const byName = new Map<string, SpanEntry[]>();
	for (const span of spans) byName.set(span.name, [...(byName.get(span.name) ?? []), span]);
	return [...byName].map(([name, runs]) => {
		const times = runs.map((run) => run.ms);
		return `- ${name}: ${plural(runs.length, 'run', 'runs')}, median ${ms(median(times))}, max ${ms(max(times))}, ${runs.filter((run) => !run.ok).length} failed`;
	});
}

function requestLines(requests: readonly RequestEntry[]): string[] {
	if (requests.length === 0) return ['- no requests recorded'];
	const failed = requests.filter((request) => request.status === 'failed').length;
	const limited = requests.filter((request) => request.status === 429).length;
	const perEndpoint = new Map<string, number>();
	for (const request of requests) {
		const key = `${request.method} ${request.endpoint}`;
		perEndpoint.set(key, (perEndpoint.get(key) ?? 0) + 1);
	}
	return [
		`- Summary: ${plural(requests.length, 'request', 'requests')}, ${failed} failed, ${limited} rate-limited (429)`,
		...[...perEndpoint].map(([key, count]) => `- ${key}: ${count}`),
		'',
		'Requests, oldest first:',
		'',
		...requests.map((request) => `- ${request.at} ${request.method} ${request.endpoint} ${String(request.status)} ${ms(request.ms)}`),
	];
}

function viewText(view: ViewVisibility): string {
	if (view === 'not open') return 'view not open';
	return view === 'visible' ? 'visible' : "hidden (the scene's loops pause out of sight)";
}

function frameLines(probe: FramesProbe): string[] {
	const sample = probe.frames > 0 ? `${plural(probe.frames, 'frame', 'frames')}, ${whole(probe.slow)} over ${SLOW_FRAME_MS} ms, slowest ${ms(probe.worstMs)}` : 'no frames arrived (the window was hidden or throttled)';
	return [`- Sample: ${sample}`, readingText('Long tasks', probe.longTasks, (tasks) => `${whole(tasks.count)}, total ${ms(tasks.totalMs)}, longest ${ms(tasks.worstMs)}`), `- Dromos view: ${viewText(probe.view)}`];
}

function vaultLines(reads: readonly VaultReadResult[]): string[] {
	if (reads.length === 0) return ['- no reads ran'];
	return reads.map((read) => {
		if (!read.outcome.ok) return `- ${read.name}: failed, ${ms(read.ms)}`;
		const { count, unreadable } = read.outcome;
		const parts = [count === null ? 'done' : whole(count)];
		if (unreadable !== undefined) parts.push(`${whole(unreadable)} unreadable`);
		return `- ${read.name}: ${parts.join(', ')}, ${ms(read.ms)}`;
	});
}

function imageLine(image: ArtImageResult): string {
	const { outcome } = image;
	const which = `- ${image.scene}, ${image.theme}: ${image.file}`;
	if (outcome.kind !== 'decoded') return `${which}: ${outcome.kind}`;
	const ratio = Number.isFinite(image.box.ratio) ? String(Math.round(image.box.ratio * 100) / 100) : 'n/a';
	const box = `box ${whole(image.box.width)} × ${whole(image.box.height)} px at ${ratio}x`;
	const needs = image.pixelsNeeded === null ? 'needs n/a (no variants)' : `needs ${whole(image.pixelsNeeded)} px wide`;
	return `${which}: ${box}, ${needs}; ${whole(outcome.width)}×${whole(outcome.height)}, ${mb(outcome.width * outcome.height * 4)} MB decoded, decode ${ms(outcome.decodeMs)}`;
}

function artLines(art: ArtProbe): string[] {
	if (art.images.length === 0) return ['- no painting shown since the plugin loaded: open Dromos first'];
	const decoded = art.images.flatMap((image) => (image.outcome.kind === 'decoded' ? [image.outcome.width * image.outcome.height * 4] : []));
	const total = decoded.reduce((sum, bytes) => sum + bytes, 0);
	return [
		...art.images.map(imageLine),
		'',
		`- Total decoded: ${mb(total)} MB in ${plural(decoded.length, 'image', 'images')}`,
		`- Not decoded: ${plural(art.notDecoded, 'other image file', 'other image files')} in the art folder (paintings not shown, their variants, walker, portrait and objects)`,
	];
}

function canPlay(answer: string): string {
	return answer === '' ? 'no' : answer;
}

function videoLines(video: VideoProbe): string[] {
	const file = video.file;
	return [
		`- VP9: ${canPlay(video.vp9)}`,
		`- VP8: ${canPlay(video.vp8)}`,
		file === null ? '- no video in the art folder' : file.outcome === 'loaded' ? `- ${file.name}: loaded in ${ms(file.ms)}` : `- ${file.name}: ${file.outcome} after ${ms(file.ms)}`,
	];
}

/**
 * The report as Markdown, ready to paste: Device, Plugin loads, View, Use cases, Habitica requests,
 * Frames, Vault reads, Art and Video, in that order (S4). A value that was not measured says why and is
 * never left out or shown as `NaN`. English only: it is a technical artifact. It holds timings, counts,
 * flags, endpoints with ids replaced and art file names; the input types have nowhere to put a token,
 * a user id, a note title or a note path (S5).
 */
export function formatPerformanceReport(input: PerformanceReportInput): string {
	const { perf, probes } = input;
	const bodies: Record<(typeof SECTION_ORDER)[number], string[]> = {
		Device: whenOk(probes.device, deviceLines),
		'Plugin loads': loadLines(perf.loads),
		View: viewLines(perf.viewEvents),
		'Use cases': spanLines(perf.spans),
		'Habitica requests': requestLines(perf.requests),
		Frames: whenOk(probes.frames, frameLines),
		'Vault reads': whenOk(probes.vaultReads, vaultLines),
		Art: whenOk(probes.art, artLines),
		Video: whenOk(probes.video, videoLines),
	};
	const out = ['# Dromos performance report', '', `Generated: ${input.generatedAt}`];
	for (const name of SECTION_ORDER) out.push('', `## ${name}`, '', ...bodies[name]);
	return `${out.join('\n')}\n`;
}
