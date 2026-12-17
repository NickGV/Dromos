import { describe, expect, it } from 'vitest';
import { attributeSlowFrames, longFrameOf, MAX_SLOW_FRAMES, scriptOrigin, type LongFrame } from '../../../src/application/diagnostics/slowFrames';

describe('scriptOrigin', () => {
	it.each([
		['plugin:dromos', 'dromos'],
		['PLUGIN:Dromos', 'dromos'],
		['app://obsidian.md/../vault/config/plugins/dromos/main.js', 'dromos'],
		['capacitor://localhost/_capacitor_file_/Documents/logos/config/plugins/dromos/main.js', 'dromos'],
		['plugin:dataview', 'plugin'],
		['app://x/config/plugins/obsidian-tasks/main.js', 'plugin'],
		['plugin:dromos-extras', 'plugin'],
		['app://x/config/plugins/dromos-extras/main.js', 'plugin'],
		['app://obsidian.md/app.js', 'obsidian'],
		['capacitor://localhost/app.js', 'obsidian'],
		['', 'obsidian'],
	])('classifies %s as %s', (url, origin) => {
		expect(scriptOrigin(url, 'dromos')).toBe(origin);
	});
});

describe('longFrameOf', () => {
	it('splits the scripts by origin and takes the style and layout time from where it started', () => {
		const frame = longFrameOf(
			{
				startTime: 1000,
				duration: 200,
				styleAndLayoutStart: 1170,
				scripts: [
					{ duration: 30, sourceURL: 'plugin:dromos' },
					{ duration: 20, sourceURL: 'plugin:dromos' },
					{ duration: 90, sourceURL: 'app://obsidian.md/app.js' },
					{ duration: 10, sourceURL: 'plugin:dataview' },
					{ duration: 5, sourceURL: 'plugin:other-one' },
				],
			},
			'dromos',
		);
		expect(frame).toEqual({ startMs: 1000, endMs: 1200, scriptMs: { dromos: 50, obsidian: 90, other: 15 }, styleLayoutMs: 30 });
	});

	it('reads a frame without scripts or style start as all rest, never NaN', () => {
		const frame = longFrameOf({ startTime: 10, duration: 80, styleAndLayoutStart: 0, scripts: [] }, 'dromos');
		expect(frame).toEqual({ startMs: 10, endMs: 90, scriptMs: { dromos: 0, obsidian: 0, other: 0 }, styleLayoutMs: 0 });
	});

	it('holds no URL, path or plugin name', () => {
		const frame = longFrameOf({ startTime: 0, duration: 100, styleAndLayoutStart: 0, scripts: [{ duration: 10, sourceURL: 'plugin:secret-plugin' }] }, 'dromos');
		expect(JSON.stringify(frame)).not.toContain('secret');
	});
});

const frame = (startMs: number, endMs: number, scriptMs = { dromos: 0, obsidian: 0, other: 0 }, styleLayoutMs = 0): LongFrame => ({ startMs, endMs, scriptMs, styleLayoutMs });

describe('attributeSlowFrames', () => {
	it('gives the duration, the scripts by origin, style and layout, and the rest of a blocked frame', () => {
		const stamps = [0, 16, 32, 232, 248];
		const slow = attributeSlowFrames(stamps, [frame(40, 230, { dromos: 20, obsidian: 100, other: 10 }, 30)]);
		expect(slow).toEqual([{ durationMs: 200, blocked: { scriptMs: { dromos: 20, obsidian: 100, other: 10 }, styleLayoutMs: 30, restMs: 40 } }]);
	});

	it('reads a slow frame with no long animation frame over it as not blocked', () => {
		const slow = attributeSlowFrames([0, 16, 120, 136], [frame(300, 400)]);
		expect(slow).toEqual([{ durationMs: 104, blocked: null }]);
	});

	it('lists the slowest first and at most 10', () => {
		const stamps = [0];
		for (let i = 1; i <= 14; i++) stamps.push((stamps[i - 1] as number) + 50 + i);
		const slow = attributeSlowFrames(stamps, []);
		expect(MAX_SLOW_FRAMES).toBe(10);
		expect(slow).toHaveLength(10);
		expect(slow.map((entry) => entry.durationMs)).toEqual([64, 63, 62, 61, 60, 59, 58, 57, 56, 55]);
	});

	it('skips frames of 50 ms or less', () => {
		expect(attributeSlowFrames([0, 16, 66, 82], [])).toEqual([]);
	});

	it('picks the long frame that overlaps the slow one most', () => {
		const slow = attributeSlowFrames([0, 200], [frame(0, 20, { dromos: 1, obsidian: 0, other: 0 }), frame(20, 190, { dromos: 0, obsidian: 150, other: 0 })]);
		expect(slow[0]?.blocked?.scriptMs.obsidian).toBe(150);
	});
});
