import type { Reward } from '../domain';
import { GameServerError, type GameServer, type ServerReward } from '../ports';
import { rewardOf } from './LoadShop';
import type { ServedGame } from './ServedGame';
import { statusForFailure, type FailedStatus } from './statusForFailure';

/** A new reward as it is written in its card. */
export interface RewardDraft {
	readonly name: string;
	/** The gold it costs, as it was typed. */
	readonly price: string;
	readonly notes: string;
}

export const BLANK_REWARD: RewardDraft = { name: '', price: '', notes: '' };

/** What came of adding or deleting a reward. */
export type RewardOutcome =
	/** The server has it, as `reward` says. */
	| { readonly kind: 'added'; readonly reward: Reward }
	| { readonly kind: 'deleted'; readonly reward: Reward }
	/** The server did not say that it was done. Trying again is safe. */
	| { readonly kind: 'failed'; readonly status: FailedStatus };

export interface EditRewardsDeps {
	readonly server: Pick<GameServer, 'createReward' | 'deleteReward'>;
	readonly game: Pick<ServedGame, 'state' | 'changed'>;
}

/** What keeps a draft from being added, or `null`. The server sells for whole gold, 1 or more. */
export function rewardProblem({ name, price }: RewardDraft): 'no-name' | 'no-price' | null {
	if (name.trim() === '') return 'no-name';
	const gold = /^\d+$/.test(price.trim()) ? Number(price) : 0;
	return gold >= 1 && Number.isSafeInteger(gold) ? null : 'no-price';
}

/** Adds and deletes the user's rewards (H3 S17). The server does not change one: a new price is a new reward. Never rejects. */
export class EditRewards {
	constructor(private readonly deps: EditRewardsDeps) {}

	/** `id` names the reward: with the same one it is added once, however many times it is tried. */
	async add(id: string, { name, price, notes }: RewardDraft): Promise<RewardOutcome> {
		const { server, game } = this.deps;
		const reward: ServerReward = { id, name: name.trim(), notes: notes.trim(), price: Number(price) };
		try {
			await server.createReward(reward);
			return { kind: 'added', reward: rewardOf(reward) };
		} catch (error) {
			return await this.addedBefore(id, error);
		} finally {
			game.changed();
		}
	}

	async remove(reward: Reward): Promise<RewardOutcome> {
		try {
			await this.deps.server.deleteReward(reward.id);
			return { kind: 'deleted', reward };
		} catch (error) {
			const isGone = error instanceof GameServerError && error.kind === 'not-found';
			return isGone ? { kind: 'deleted', reward } : { kind: 'failed', status: statusForFailure(error) };
		} finally {
			this.deps.game.changed();
		}
	}

	/** An earlier try arrived and its answer was lost: the reward is the one the server kept then. */
	private async addedBefore(id: string, error: unknown): Promise<RewardOutcome> {
		const failed: RewardOutcome = { kind: 'failed', status: statusForFailure(error) };
		if (!(error instanceof GameServerError) || error.reason !== 'id_taken') return failed;
		try {
			this.deps.game.changed();
			const kept = (await this.deps.game.state()).rewards.find((reward) => reward.id === id);
			return kept ? { kind: 'added', reward: rewardOf(kept) } : failed;
		} catch (unanswered) {
			return { kind: 'failed', status: statusForFailure(unanswered) };
		}
	}
}
