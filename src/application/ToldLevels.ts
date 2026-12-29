import type { DeviceStore } from '../ports';
import type { Levels } from './gameEvents';

const KEY = 'server-told';

/** The levels this device has told the user of. */
export interface Told extends Levels {
	/** The highest level the character has had: the gold of a level is paid once, also when the level is lost and reached again. */
	readonly highest: number;
}

/** Remembers on this device which levels have been announced, so each one is told once (H3 S8). Of one account, the last one. */
export class ToldLevels {
	constructor(
		private readonly store: DeviceStore,
		private readonly account: () => string,
	) {}

	/** `null` when nothing was told yet of this account, and then nothing is news. */
	read(): Told | null {
		const kept = this.store.read(KEY);
		if (!isRecord(kept) || kept.account !== this.account()) return null;
		const { curves, character, highest, skills } = kept;
		if (typeof curves !== 'string' || !isLevel(character) || !isLevel(highest) || !isRecord(skills)) return null;
		return { curves, character, highest, skills: Object.fromEntries(Object.entries(skills).filter((entry): entry is [string, number] => isLevel(entry[1]))) };
	}

	write(levels: Levels): void {
		const highest = Math.max(levels.character, this.read()?.highest ?? 0);
		this.store.write(KEY, { account: this.account(), ...levels, highest });
	}
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isLevel(value: unknown): value is number {
	return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}
