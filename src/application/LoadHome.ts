import type { Character } from '../domain';
import type { BriefingLoadResult, BriefingRepository, CharacterRepository, RememberedGame } from '../ports';
import type { QuestSnapshot, QuestState } from './QuestState';
import type { ServedGame } from './ServedGame';

export interface LoadHomeDeps {
	readonly characters: Pick<CharacterRepository, 'loadName'>;
	readonly briefings: BriefingRepository;
	readonly game: Pick<ServedGame, 'last'>;
	readonly state: QuestState;
}

/** A note that cannot be read is said so, not hidden. */
export type CharacterState =
	| { readonly kind: 'found'; readonly character: Character }
	| { readonly kind: 'missing'; readonly path: string }
	| { readonly kind: 'unreadable' }
	/** There is a name, and this device has never heard of its game. */
	| { readonly kind: 'no-game' };
export type BriefingState = BriefingLoadResult | { readonly kind: 'unreadable' };

/** What the home view shows: the character and the briefing, and the session's quests. */
export interface HomeSnapshot {
	readonly character: CharacterState;
	readonly briefing: BriefingState;
	readonly quests: QuestSnapshot;
	/** The version of the game the character shows; `null` when none is known. */
	readonly version: number | null;
}

/**
 * Composes the notes with the last game this device knows (H3 S5, S6): `Character.md` gives only the
 * name. Never touches the network (D1); reads the notes on every call, so a hand edit shows on reopen.
 * Never rejects: each note answers for itself, so one that fails takes nothing else down,
 * and the quests still sync.
 */
export class LoadHome {
	constructor(private readonly deps: LoadHomeDeps) {}

	async execute(): Promise<HomeSnapshot> {
		const { characters, briefings, game, state } = this.deps;
		const [note, briefing] = await Promise.all([readable(() => characters.loadName()), readable(() => briefings.load())]);
		const last = game.last();
		return { character: note.kind === 'found' ? characterOf(note.name, last) : note, briefing, quests: state.snapshot(), version: last?.state.version ?? null };
	}
}

function characterOf(name: string, last: RememberedGame | null): CharacterState {
	if (last === null) return { kind: 'no-game' };
	const { title, level, xp, xpIntoLevel, xpToNext, stats, startedOn } = last.state.character;
	return { kind: 'found', character: { name, title: title ?? '', level, totalXp: xp, xpIntoLevel, xpToNext, stats, gameStart: startedOn } };
}

async function readable<T>(read: () => Promise<T>): Promise<T | { readonly kind: 'unreadable' }> {
	try {
		return await read();
	} catch {
		return { kind: 'unreadable' };
	}
}
