import type { PurseEntry } from '../domain';
import type { CharacterRepository, Clock, DeviceStore, GameCopy, ServerPurseEntry, ServerState, SkillRepository } from '../ports';
import { ledgerRow } from './gameProjection';
import type { ServedGame } from './ServedGame';

const KEY = 'vault-copy';

/** What went wrong in a copy. */
export type CopyTrouble =
	/** A note could not be written. */
	| 'partial'
	/** The note of a skill holds more progress than the server: it was left as it is. */
	| 'skills-ahead'
	/** The rest wrote nothing. */
	| 'no-answer'
	| 'no-character'
	/** The notes hold a game the server does not have: it was not imported, or somebody played after it was. */
	| 'behind';

export type CopyStatus =
	| { readonly kind: 'off' }
	/** `copiedAt` is when the last copy without trouble was made, `null` before the first; `trouble` is of the last one. */
	| { readonly kind: 'on'; readonly copiedAt: Date | null; readonly trouble: CopyTrouble | null };

export interface CopyGameDeps {
	readonly game: Pick<ServedGame, 'state' | 'ledger' | 'purse'>;
	readonly notes: GameCopy;
	readonly skills: Pick<SkillRepository, 'writeProjection'>;
	readonly characters: Pick<CharacterRepository, 'saveCharacter'>;
	/** The switch is of this device: with it in the settings, every device would write the same notes. */
	readonly store: DeviceStore;
	readonly clock: Clock;
	/** Whose game goes to which notes: the account and the folder of the settings. */
	readonly owner: () => string;
}

/** The XP each note got from the last copy: a note that still holds it may go down, since something was undone. */
interface Written {
	readonly character: number | null;
	readonly skills: Readonly<Record<string, number>>;
}

interface Kept {
	readonly owner: string;
	readonly on: boolean;
	readonly copiedAt: string | null;
	readonly trouble: CopyTrouble | null;
	readonly written: Written;
}

/**
 * Copies the game of the server into the notes (H3 S14): the ledger, the purse, and the progress of the character and
 * the skills. Off until it is turned on in one device, for one account and one folder. The plugin reads none of it back.
 * A progress the notes hold and the server does not is never written over.
 */
export class CopyGame {
	private last: Promise<CopyTrouble | null> = Promise.resolve(null);

	constructor(private readonly deps: CopyGameDeps) {}

	status(): CopyStatus {
		const kept = this.kept();
		return kept?.on ? { kind: 'on', copiedAt: kept.copiedAt === null ? null : new Date(kept.copiedAt), trouble: kept.trouble } : { kind: 'off' };
	}

	/** Turns it on and makes the first copy; answers why it could not, and then it stays off. Never rejects. */
	async turnOn(): Promise<CopyTrouble | null> {
		const before = this.kept();
		this.keep({ owner: this.deps.owner(), on: true, copiedAt: before?.copiedAt ?? null, trouble: null, written: before?.written ?? NOTHING });
		const trouble = await this.execute();
		if (trouble === null || trouble === 'partial' || trouble === 'skills-ahead') return null;
		this.turnOff();
		return trouble;
	}

	turnOff(): void {
		const kept = this.kept();
		if (kept) this.keep({ ...kept, on: false });
	}

	/** Makes one copy, after the one that is being made; nothing while it is off. Never rejects. */
	execute(): Promise<CopyTrouble | null> {
		this.last = this.last.then(() => this.copy()).catch(() => 'partial' as const);
		return this.last;
	}

	private async copy(): Promise<CopyTrouble | null> {
		const before = this.kept();
		if (!before?.on) return null;
		const written = { character: before.written.character, skills: { ...before.written.skills } };
		// Turned off, or with another account or folder in the settings, since the last note.
		const isWanted = (): boolean => this.kept()?.on === true && this.deps.owner() === before.owner;
		const trouble = await this.write(written, isWanted);
		const kept = this.kept();
		if (kept?.owner === before.owner) this.keep({ ...kept, copiedAt: trouble === null && kept.on ? this.deps.clock.now().toISOString() : kept.copiedAt, trouble, written });
		return trouble;
	}

	private async write(written: { character: number | null; skills: Record<string, number> }, isWanted: () => boolean): Promise<CopyTrouble | null> {
		const { game, notes, skills, characters, clock } = this.deps;
		const answers = await Promise.all([game.ledger(), game.purse()])
			.then(async ([rows, purse]) => ({ rows, purse, state: await game.state() }))
			.catch(() => null);
		if (answers === null) return 'no-answer';
		const { rows, purse, state } = answers;
		if (!isWanted()) return null;
		if (!hasHistory(state, notes.firstLedgerMonth())) return 'behind';

		// The character goes first: it says whether the notes are of this game.
		const { level, xp, xpToNext, stats, startedOn } = state.character;
		const saved = await characters.saveCharacter({ level, totalXp: xp, xpToNext, stats, gameStart: startedOn, lastSync: clock.now().toISOString() }, written.character).catch(() => null);
		if (saved === null) return 'partial';
		if (saved === 'missing') return 'no-character';
		if (saved === 'ahead') return 'behind';
		written.character = xp;
		const kept = this.kept();
		// At once: Obsidian may be closed before the copy ends.
		if (kept && isWanted()) this.keep({ ...kept, written });

		let trouble: CopyTrouble | null = null;
		const attempt = async (write: () => Promise<unknown>): Promise<void> => {
			if (!isWanted()) return;
			await write().catch(() => {
				trouble = 'partial';
			});
		};
		await attempt(() => notes.addRows(rows.filter(({ imported }) => !imported).map(ledgerRow)));
		await attempt(() => notes.addEntries(purse.entries.flatMap(entryOf)));
		for (const skill of state.skills) {
			await attempt(async () => {
				const { id, unlockedOn } = skill;
				const result = await skills.writeProjection(id, { unlocked: unlockedOn !== null, unlockedOn, level: skill.level, xp: skill.xp, xpToNext: skill.xpToNext }, written.skills[id] ?? null);
				if (result === 'ahead') trouble ??= 'skills-ahead';
				else written.skills[id] = skill.xp;
			});
		}
		return trouble;
	}

	/** What this device keeps for the account and the folder in the settings; `null` when it was never on for them. */
	private kept(): Kept | null {
		const kept = this.deps.store.read(KEY);
		if (typeof kept !== 'object' || kept === null) return null;
		const { owner, on, copiedAt, trouble, written } = kept as Kept;
		return owner === this.deps.owner() ? { owner, on, copiedAt, trouble, written } : null;
	}

	private keep(kept: Kept): void {
		this.deps.store.write(KEY, kept);
	}
}

const NOTHING: Written = { character: null, skills: {} };

/** Whether the game of the server goes back as far as the ledger of the notes. One that does not was not imported. */
function hasHistory({ character }: ServerState, firstMonth: string | null): boolean {
	return firstMonth === null || (character.startedOn !== null && character.startedOn.slice(0, 7) <= firstMonth);
}

/** The purse of the notes has purchases and level bonuses (ADR-019); the gold of the tasks and the habits stays on the server. */
function entryOf({ day, kind, what, gold, level, offer }: ServerPurseEntry): PurseEntry[] {
	return kind === 'purchase' || kind === 'bonus' ? [{ date: day, kind, what, gold, level, offer }] : [];
}
