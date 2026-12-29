import { withPlays } from '../../src/application/PendingPlays';
import { GameServerError, type GameServer, type ServerPlayed, type TaskChanges, type TaskPlay, type NewServerTask, type ServerGoldMoved, type ServerKey, type ServerLedgerRow, type ServerPurchase, type ServerPurse, type ServerRules, type ServerSkill, type ServerState, type ServerTask } from '../../src/ports';

/** A game server that answers what the test says, and records what it was asked and told. */
export class FakeGameServer implements GameServer {
	readonly asked: string[] = [];
	/** The writes, in order. */
	readonly told: { readonly what: 'skill' | 'rules' | 'title' | 'purchase'; readonly value: unknown }[] = [];
	/** The tasks created, in order. */
	readonly created: NewServerTask[] = [];
	/** What was done with the tasks, in order, and the key of each. */
	readonly plays: { readonly play: TaskPlay; readonly key: string }[] = [];
	/** The changes of the tasks, in order. */
	readonly edits: { readonly id: string; readonly changes: TaskChanges }[] = [];
	readonly deleted: string[] = [];
	/** What the next plays move. */
	moves: Omit<ServerPlayed, 'version'> = { xp: 0, gold: 0, streak: 0 };
	/** Creates the tasks and says nothing: the answer is lost on its way. */
	losesAnswers = false;
	/** Rejects the next questions while it is set. */
	failure: Error | null = null;
	/** Tasks that are not in the state: done before today, or deleted. */
	otherTasks: readonly ServerTask[] = [];
	gold: ServerPurse = { offersBought: [], entries: [] };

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

	purse(from: string, to: string): Promise<ServerPurse> {
		return this.answer(`purse ${from} ${to}`, { ...this.gold, entries: this.gold.entries.filter(({ day }) => day >= from && day <= to) });
	}

	tasks(ids: readonly string[]): Promise<readonly ServerTask[]> {
		return this.answer(
			`tasks ${ids.join(' ')}`,
			[...this.game.tasks, ...this.game.habits, ...this.otherTasks].filter(({ id }) => ids.includes(id)),
		);
	}

	putSkill(skill: Pick<ServerSkill, 'id' | 'stat' | 'unlockedOn'>): Promise<void> {
		return this.tell('skill', skill, () => {
			const { skills } = this.game;
			const before = skills.find(({ id }) => id === skill.id);
			const level = skill.unlockedOn === null ? { level: 0, xpToNext: null, rankIndex: null } : { level: 1, xpToNext: 100, rankIndex: 0 };
			const after: ServerSkill = { xp: 0, xpIntoLevel: 0, todosDone: 0, ...level, ...before, ...(before?.unlockedOn ? {} : level), ...skill };
			return { skills: [...skills.filter(({ id }) => id !== skill.id), after] };
		});
	}

	putRules(rules: ServerRules): Promise<void> {
		return this.tell('rules', rules, () => ({ rules }));
	}

	putTitle(title: string): Promise<void> {
		return this.tell('title', title, () => ({ character: { ...this.game.character, title } }));
	}

	async createTask(task: NewServerTask): Promise<void> {
		await this.answer(`create ${task.title}`, null);
		if (this.created.some(({ id }) => id === task.id)) throw new GameServerError('conflict', { reason: 'id_taken' });
		this.created.push(task);
		if (this.losesAnswers) throw new GameServerError('offline');
	}

	async editTask(id: string, changes: TaskChanges): Promise<void> {
		await this.answer(`edit ${id}`, null);
		this.edits.push({ id, changes });
	}

	async deleteTask(id: string): Promise<void> {
		await this.answer(`delete ${id}`, null);
		this.deleted.push(id);
		this.game = { ...this.game, tasks: this.game.tasks.filter((task) => task.id !== id), version: this.game.version + 1 };
	}

	async play(play: TaskPlay, key: string): Promise<ServerPlayed> {
		await this.answer(`${play.kind} ${play.taskId}`, null);
		this.plays.push({ play, key });
		const version = this.game.version + 1;
		this.game = { ...withPlays(this.game, [play]), version };
		return { version, ...this.moves };
	}

	/** Sells as the server does: an offer once, and nothing the gold does not pay. */
	async buy(purchase: ServerPurchase): Promise<ServerGoldMoved> {
		await this.answer('purchase', null);
		const { rewards, gold, today } = this.game;
		const reward = 'rewardId' in purchase ? rewards.find(({ id }) => id === purchase.rewardId) : null;
		if (reward === undefined) throw new GameServerError('not-found');
		const { what, price, offer } = 'rewardId' in purchase ? { what: reward?.name ?? '', price: reward?.price ?? 0, offer: null } : purchase;
		if (offer !== null && this.gold.offersBought.includes(offer)) throw new GameServerError('conflict', { reason: 'offer_already_bought' });
		if (price > gold) throw new GameServerError('conflict', { reason: 'not_enough_gold' });
		this.told.push({ what: 'purchase', value: purchase });
		this.game = { ...this.game, gold: gold - price, version: this.game.version + 1 };
		this.gold = {
			offersBought: [...this.gold.offersBought, ...(offer === null ? [] : [offer])],
			entries: [...this.gold.entries, { day: today, kind: 'purchase', what, gold: -price, level: null, offer, taskId: null, taskDay: null }],
		};
		return { gold: -price, balance: gold - price };
	}

	private async tell(what: 'skill' | 'rules' | 'title', value: unknown, change: () => Partial<ServerState>): Promise<void> {
		await this.answer(what, null);
		this.told.push({ what, value });
		this.game = { ...this.game, ...change(), version: this.game.version + 1 };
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
