import type { FrameStats } from './frameStats';

/**
 * What the on-demand probes measured (perf-diagnostics S3). The types hold numbers, flags and the names of
 * art files only: no field can carry the Habitica token or user id, a note title or a note path (S5).
 */

/** A value measured, or the reason it was not: "not supported", "failed", "view not open". */
export type Reading<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly reason: string };

export interface PlatformFlags {
	readonly desktopApp: boolean;
	readonly mobileApp: boolean;
	readonly phone: boolean;
	readonly tablet: boolean;
	readonly ios: boolean;
	readonly android: boolean;
}

export interface HeapUsage {
	readonly usedBytes: number;
	readonly totalBytes: number;
	readonly limitBytes: number;
}

export interface DeviceProbe {
	readonly obsidianApiVersion: string;
	readonly pluginVersion: string;
	readonly platform: PlatformFlags;
	/** The window's size in CSS px. */
	readonly viewport: { readonly width: number; readonly height: number };
	readonly devicePixelRatio: number;
	readonly hardwareConcurrency: Reading<number>;
	readonly deviceMemoryGb: Reading<number>;
	readonly heap: Reading<HeapUsage>;
}

/** Whether the Dromos view was on screen while the frames were sampled. */
export type ViewVisibility = 'visible' | 'hidden' | 'not open';

export interface LongTaskStats {
	readonly count: number;
	readonly totalMs: number;
	readonly worstMs: number;
}

export interface FramesProbe extends FrameStats {
	readonly longTasks: Reading<LongTaskStats>;
	readonly view: ViewVisibility;
}

/** One timed read of the vault: a count of what it found, and how many entries it could not read. */
export interface VaultReadResult {
	readonly name: string;
	readonly ms: number;
	readonly outcome: { readonly ok: true; readonly count: number | null; readonly unreadable?: number } | { readonly ok: false };
}

export type ArtImageOutcome =
	| { readonly kind: 'decoded'; readonly width: number; readonly height: number; readonly decodeMs: number }
	| { readonly kind: 'timeout' }
	| { readonly kind: 'failed' };

export interface ArtImageResult {
	/** The file name inside the art folder, which the report may show. */
	readonly name: string;
	readonly outcome: ArtImageOutcome;
}

export interface ArtProbe {
	/** Viewport width × `devicePixelRatio`: the width in pixels the screen actually needs. */
	readonly screenPixelWidth: number;
	readonly images: readonly ArtImageResult[];
}

export interface VideoFileResult {
	readonly name: string;
	readonly outcome: 'loaded' | 'error' | 'timeout';
	readonly ms: number;
}

export interface VideoProbe {
	/** `canPlayType` answers: `''`, `'maybe'` or `'probably'`. */
	readonly vp9: string;
	readonly vp8: string;
	/** The first `.webm` of the art folder, or `null` when it has none. */
	readonly file: VideoFileResult | null;
}

export interface ProbeResults {
	readonly device: Reading<DeviceProbe>;
	readonly frames: Reading<FramesProbe>;
	readonly vaultReads: Reading<readonly VaultReadResult[]>;
	readonly art: Reading<ArtProbe>;
	readonly video: Reading<VideoProbe>;
}

/** Which probe is running, for the modal's progress line. `done` of `total` is given for the long ones. */
export interface ProbeProgress {
	readonly step: 'device' | 'frames' | 'vault' | 'art' | 'video';
	readonly done?: number;
	readonly total?: number;
}
