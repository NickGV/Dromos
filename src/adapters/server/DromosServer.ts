import { GameServerError, SERVER_PERMISSIONS, type GameServer, type GameServerFailure, type NewServerTask, type ServerGoldMoved, type ServerKey, type ServerLedgerRow, type ServerPlayed, type ServerPurchase, type ServerPurse, type ServerReward, type ServerRules, type ServerSkill, type ServerState, type ServerTask, type TaskWrite } from '../../ports';
import { listFrom, recordFrom, textFrom } from './answers';
import { goldMovedFrom, ledgerFrom, playedFrom, purseFrom, stateFrom, tasksFrom } from './gameAnswers';
import type { ReadAnswer, ServerClient } from './ServerClient';

/** `GameServer` over the HTTP contract of `dromos-api`. */
export class DromosServer implements GameServer {
	constructor(
		private readonly client: ServerClient,
		/** A new idempotency key. */
		private readonly newKey: () => string,
	) {}

	whoAmI(): Promise<ServerKey> {
		return this.client.get('/me', (json) => {
			const key = recordFrom(recordFrom(json).key);
			const granted = listFrom(key.permissions, textFrom);
			return { name: textFrom(key.name), permissions: SERVER_PERMISSIONS.filter((permission) => granted.includes(permission)) };
		});
	}

	state(): Promise<ServerState> {
		return this.client.get('/state', stateFrom);
	}

	ledger(from: string, to: string): Promise<readonly ServerLedgerRow[]> {
		return this.client.get(`/ledger?from=${from}&to=${to}`, ledgerFrom);
	}

	purse(from: string, to: string): Promise<ServerPurse> {
		return this.client.get(`/purse?from=${from}&to=${to}`, purseFrom);
	}

	tasks(ids: readonly string[]): Promise<readonly ServerTask[]> {
		return this.client.get(`/tasks?ids=${ids.join(',')}`, tasksFrom);
	}

	putSkill({ id, stat, unlockedOn }: Pick<ServerSkill, 'id' | 'stat' | 'unlockedOn'>): Promise<void> {
		return this.put(`/skills/${encodeURIComponent(id)}`, { stat, unlockedOn });
	}

	putRules(rules: ServerRules): Promise<void> {
		return this.put('/rules', rulesBody(rules));
	}

	putTitle(title: string): Promise<void> {
		return this.put('/title', { title });
	}

	createTask(task: NewServerTask): Promise<void> {
		return this.write('POST', '/tasks', task, itsId);
	}

	send(write: TaskWrite, key: string): Promise<ServerPlayed> {
		/** One that earns nothing answers with the id of the task. */
		const edit = (method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<ServerPlayed> =>
			this.write(
				method,
				path,
				body,
				(json, version) => {
					itsId(json);
					return { version: version(), xp: 0, gold: 0, streak: 0 };
				},
				key,
			);
		if (write.kind === 'create') return edit('POST', '/tasks', write.task);
		const task = `/tasks/${write.taskId}`;
		switch (write.kind) {
			case 'edit':
				return edit('PATCH', task, write.changes);
			case 'delete':
				return edit('DELETE', task);
			case 'tick':
			case 'untick':
				return edit('POST', `${task}/checklist/${write.itemId}/${write.kind}`);
			case 'up':
			case 'down':
				return this.write('POST', `${task}/score`, { direction: write.kind, day: write.day }, (json, version) => ({ version: version(), xp: 0, gold: goldMovedFrom(json).gold, streak: 0 }), key);
			case 'complete':
			case 'undo':
				return this.write('POST', `${task}/${write.kind}`, { day: write.day }, (json, version) => ({ version: version(), ...playedFrom(json) }), key);
		}
	}

	buy(purchase: ServerPurchase): Promise<ServerGoldMoved> {
		return this.write('POST', '/purchases', purchase, goldMovedFrom);
	}

	createReward(reward: ServerReward): Promise<void> {
		return this.write('POST', '/rewards', reward, itsId);
	}

	deleteReward(id: string): Promise<void> {
		return this.write('DELETE', `/rewards/${encodeURIComponent(id)}`, undefined, itsId);
	}

	/** It may arrive and its answer be lost: sent again with the same key, the server does it once and answers the same. */
	private async write<T>(method: 'POST' | 'PATCH' | 'DELETE', path: string, body: unknown, read: ReadAnswer<T>, key = this.newKey()): Promise<T> {
		const send = (): Promise<T> => this.client.write(method, path, read, { key, body });
		try {
			return await send();
		} catch (error) {
			if (!isOneOf(error, 'offline', 'unavailable')) throw error;
			return send().catch((second: unknown) => {
				// Turned away at the door: that says nothing about the first one, which may have been done.
				throw isOneOf(second, 'rate-limited', 'unauthorized') ? error : second;
			});
		}
	}

	/** What the write leaves is read in the next state; here it is enough that the server answered. */
	private put(path: string, body: unknown): Promise<void> {
		return this.client.write('PUT', path, (json) => void recordFrom(json), { key: this.newKey(), body });
	}
}

/** The answer of a change of a task: its id. */
function itsId(json: unknown): void {
	textFrom(recordFrom(json).id);
}

function isOneOf(error: unknown, ...kinds: readonly GameServerFailure[]): boolean {
	return error instanceof GameServerError && kinds.includes(error.kind);
}

/** The rules named as in `Rules.md`, which is how the server takes them. */
function rulesBody({ xp, characterCurve, skillCurve, rankLevels, goldPerLevel, gold }: ServerRules): unknown {
	return {
		xp: { todo: xp.todo, daily: xp.daily, streak_bonus: xp.streakBonus },
		level_curve: characterCurve,
		skill_curve: skillCurve,
		rank_levels: rankLevels,
		gold_per_level: goldPerLevel,
		gold: { todo: gold.todo, daily: gold.daily, streak_bonus: gold.streakBonus, habit: gold.habit },
	};
}
