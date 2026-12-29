import type { PurseEntry } from '../domain';
import type { CharacterRepository, Clock, DeviceStore, GameCopy, ServerPurseEntry, ServerState, SkillRepository } from '../ports';
import { ledgerRow } from './gameProjection';
import type { ServedGame } from './ServedGame';

const KEY = 'vault-copy';

export type CopyStatus =
	| { readonly kind: 'off' }
	/** `copiedAt` is when the last whole copy was made, `null` before the first; `failed` says that the last try was not whole. */
	| { readonly kind: 'on'; readonly copiedAt: Date | null; readonly failed: boolean };

/** What came of turning it on. `no-history`: the server does not have what the notes of the ledger tell. */
export type CopyAnswer = 'on' | 'no-history' | 'no-answer';

export interface CopyGameDeps {
	readonly game: Pick<ServedGame, 'state' | 'ledger' | 'purse'>;
	readonly notes: GameCopy;
	readonly skills: Pick<SkillRepository, 'writeProjection'>;
	readonly characters: Pick<CharacterRepository, 'loadName' | 'saveCharacter'>;
	/** The switch is of this device: with it in the settings, every device would write the same notes. */
	readonly store: DeviceStore;
	readonly clock: Clock;
	/** Who the settings say is asking, and where. */
	readonly account: () => string;
}

interface Kept {
	readonly account: string;
	readonly copiedAt: string | null;
	readonly failed: boolean;
}

/**
 * Copies the game of the server into the notes (H3 S14): the ledger, the purse, and the progress of the character and
 * the skills. Off until it is turned on in one device, for one account. The plugin reads none of it back.
 */
export class CopyGame {
	private last: Promise<void> = Promise.resolve();

	constructor(private readonly deps: CopyGameDeps) {}

	status(): CopyStatus {
		const kept = this.kept();
		return kept === null ? { kind: 'off' } : { kind: 'on', copiedAt: kept.copiedAt === null ? null : new Date(kept.copiedAt), failed: kept.failed };
	}

	/** Turns it on and makes the first copy. Never rejects. */
	async turnOn(): Promise<CopyAnswer> {
		const { game, notes, account } = this.deps;
		const owner = account();
		try {
			if (!hasHistory(await game.state(), notes.firstLedgerMonth())) return 'no-history';
		} catch {
			return 'no-answer';
		}
		if (account() !== owner) return 'no-answer';
		this.keep({ account: owner, copiedAt: null, failed: false });
		await this.execute();
		return 'on';
	}

	turnOff(): void {
		this.deps.store.write(KEY, null);
	}

	/** Makes one copy, after the one that is being made; nothing while it is off. Never rejects. */
	execute(): Promise<void> {
		this.last = this.last.then(() => this.copy());
		return this.last;
	}

	private async copy(): Promise<void> {
		const { game, notes, skills, characters, clock } = this.deps;
		const before = this.kept();
		if (before === null) return;
		let failed = false;
		const attempt = async (write: () => Promise<unknown>): Promise<void> => {
			// Turned off, or with another account in the settings, since the last note.
			if (this.kept()?.account !== before.account) return;
			await write().catch(() => {
				failed = true;
			});
		};
		try {
			// Without the character, the folder in the settings is not the one of the game, or its notes have not arrived yet.
			if ((await characters.loadName()).kind === 'missing') throw new Error('There is no Character.md');
			const [rows, purse] = [await game.ledger(), await game.purse()];
			const state = await game.state();
			await attempt(() => notes.addRows(rows.filter(({ imported }) => !imported).map(ledgerRow)));
			await attempt(() => notes.addEntries(purse.entries.flatMap(entryOf)));
			for (const { id, unlockedOn, level, xp, xpToNext } of state.skills) {
				await attempt(() => skills.writeProjection(id, { unlocked: unlockedOn !== null, unlockedOn, level, xp, xpToNext }));
			}
			const { level, xp, xpToNext, stats, startedOn } = state.character;
			await attempt(() => characters.saveCharacter({ level, totalXp: xp, xpToNext, stats, gameStart: startedOn, lastSync: clock.now().toISOString() }));
		} catch {
			failed = true;
		}
		if (this.kept()?.account === before.account) this.keep({ ...before, copiedAt: failed ? before.copiedAt : clock.now().toISOString(), failed });
	}

	/** What this device keeps of the account in the settings; `null` when the copy is off for it. */
	private kept(): Kept | null {
		const kept = this.deps.store.read(KEY);
		if (typeof kept !== 'object' || kept === null) return null;
		const { account, copiedAt, failed } = kept as Partial<Record<keyof Kept, unknown>>;
		if (typeof account !== 'string' || account !== this.deps.account()) return null;
		return { account, copiedAt: typeof copiedAt === 'string' && !Number.isNaN(Date.parse(copiedAt)) ? copiedAt : null, failed: failed === true };
	}

	private keep(kept: Kept): void {
		this.deps.store.write(KEY, kept);
	}
}

/** Whether the game of the server goes back as far as the ledger of the notes. One that does not was not imported, and its copy would undo the progress the notes tell. */
function hasHistory({ character }: ServerState, firstMonth: string | null): boolean {
	return firstMonth === null || (character.startedOn !== null && character.startedOn.slice(0, 7) <= firstMonth);
}

/** The purse of the notes has purchases and level bonuses (ADR-019); the gold of the tasks and the habits stays on the server. */
function entryOf({ day, kind, what, gold, level, offer }: ServerPurseEntry): PurseEntry[] {
	return kind === 'purchase' || kind === 'bonus' ? [{ date: day, kind, what, gold, level, offer }] : [];
}
