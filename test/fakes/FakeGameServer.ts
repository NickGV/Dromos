import type { GameServer, ServerKey, ServerLedgerRow, ServerState } from '../../src/ports';

/** A game server that answers what the test says, and records what it was asked. */
export class FakeGameServer implements GameServer {
	readonly asked: string[] = [];
	/** Rejects the next questions while it is set. */
	failure: Error | null = null;

	constructor(
		public game: ServerState,
		public rows: readonly ServerLedgerRow[] = [],
	) {}

	whoAmI(): Promise<ServerKey> {
		return this.answer('me', { name: 'test', permissions: ['read', 'play', 'edit'] });
	}

	state(): Promise<ServerState> {
		return this.answer('state', this.game);
	}

	ledger(from: string, to: string): Promise<readonly ServerLedgerRow[]> {
		return this.answer(
			`ledger ${from} ${to}`,
			this.rows.filter(({ day }) => day >= from && day <= to),
		);
	}

	/** Answers with what the game was when it was asked, on a later turn as the network does. */
	private async answer<T>(question: string, value: T): Promise<T> {
		this.asked.push(question);
		const { failure } = this;
		await Promise.resolve();
		if (failure) throw failure;
		return value;
	}
}
