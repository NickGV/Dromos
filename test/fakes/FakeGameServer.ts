import { withWrites } from '../../src/application/taskWrites';
import { GameServerError, type GameServer, type ServerPlayed, type NewServerTask, type TaskWrite, type ServerGoldMoved, type ServerKey, type ServerLedgerRow, type ServerPurchase, type ServerPurse, type ServerReward, type ServerRules, type ServerSkill, type ServerState, type ServerTask } from '../../src/ports';

/** A game server that answers what the test says, and records what it was asked and told. */
export class FakeGameServer implements GameServer {
	readonly asked: string[] = [];
	/** The writes, in order. */
	readonly told: { readonly what: 'skill' | 'rules' | 'title' | 'purchase' | 'reward' | 'reward-deleted'; readonly value: unknown }[] = [];
	/** The tasks created from a note, in order. */
	readonly created: NewServerTask[] = [];
	/** What was done with the tasks, in order and once each, with its key. */
	readonly sent: { readonly write: TaskWrite; readonly key: string }[] = [];
	/** What it says no to, whatever comes; `null` for the rest. */
	refuses: (write: TaskWrite) => Error | null = () => null;
	private readonly answered = new Map<string, ServerPlayed>();
	/** What the next writes move. */
	moves: Omit<ServerPlayed, 'version'> = { xp: 0, gold: 0, streak: 0 };
	/** Does what it is told and says nothing: the answer is lost on its way. */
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

	/** Does each key once, as the server does, and answers the same when it comes again. */
	async send(write: TaskWrite, key: string): Promise<ServerPlayed> {
		await this.answer(`${write.kind} ${write.kind === 'create' ? write.task.id : write.taskId}`, null);
		// The server takes the score of a habit about a date, never about `today`.
		const refusal = 'day' in write && write.day === 'today' && (write.kind === 'up' || write.kind === 'down') ? new GameServerError('not-valid') : this.refuses(write);
		if (refusal) throw refusal;
		let answer = this.answered.get(key);
		if (!answer) {
			this.sent.push({ write, key });
			this.game = { ...withWrites(this.game, [write]), version: this.game.version + 1 };
			answer = { version: this.game.version, ...this.moves };
			this.answered.set(key, answer);
		}
		if (this.losesAnswers) throw new GameServerError('offline');
		return answer;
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

	async createReward(reward: ServerReward): Promise<void> {
		await this.answer('create reward', null);
		if (this.game.rewards.some(({ id }) => id === reward.id)) throw new GameServerError('conflict', { reason: 'id_taken' });
		this.keepRewards('reward', reward, [...this.game.rewards, reward]);
	}

	async deleteReward(id: string): Promise<void> {
		await this.answer('delete reward', null);
		if (!this.game.rewards.some((reward) => reward.id === id)) throw new GameServerError('not-found');
		this.keepRewards('reward-deleted', id, this.game.rewards.filter((reward) => reward.id !== id));
	}

	private keepRewards(what: 'reward' | 'reward-deleted', value: unknown, rewards: readonly ServerReward[]): void {
		this.told.push({ what, value });
		this.game = { ...this.game, rewards, version: this.game.version + 1 };
		if (this.losesAnswers) throw new GameServerError('offline');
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
