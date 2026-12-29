import { isGrantedTitle } from '../domain';
import type { GameServer, TitleRepository } from '../ports';
import type { ServedGame } from './ServedGame';

/**
 * How choosing a title ended (titles S5): saved; refused, since Esdras did not grant it; or failed, `Titles.md`
 * or the server did not answer. Only `saved` changed anything.
 */
export type ChooseTitleOutcome = 'saved' | 'refused' | 'failed';

export interface ChooseTitleDeps {
	/** `Titles.md`, read again at each choice: what the card showed may be gone. */
	readonly titles: TitleRepository;
	readonly server: Pick<GameServer, 'putTitle'>;
	readonly game: Pick<ServedGame, 'changed' | 'state'>;
}

/**
 * Tells the server the chosen title (titles S2, ADR-020, H3 S7), only when it is the text of a title `Titles.md`
 * holds now. Anything else is refused and nothing is sent. Never rejects.
 */
export class ChooseTitle {
	constructor(private readonly deps: ChooseTitleDeps) {}

	async execute(title: string): Promise<ChooseTitleOutcome> {
		const { titles, server, game } = this.deps;
		try {
			if (!isGrantedTitle((await titles.load()).titles, title)) return 'refused';
			await server.putTitle(title);
		} catch {
			return 'failed';
		}
		game.changed();
		// So the plaque shows it already. The title is saved even when the game cannot be read again.
		await game.state().catch(() => undefined);
		return 'saved';
	}
}
