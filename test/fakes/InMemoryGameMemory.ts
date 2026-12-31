import type { GameMemory, RememberedGame } from '../../src/ports';

/** What a device remembers of each account, held in memory. */
export class InMemoryGameMemory implements GameMemory {
	private readonly games = new Map<string, RememberedGame>();

	recall(account: string): RememberedGame | null {
		return this.games.get(account) ?? null;
	}

	remember(account: string, game: RememberedGame): void {
		this.games.set(account, game);
	}
}
