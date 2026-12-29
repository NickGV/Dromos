import { GameServerError, type GameServer, type ServerDaily, type ServerTodo } from '../ports';
import type { ServedGame } from './ServedGame';
import { statusForFailure, type FailedStatus } from './statusForFailure';
import { changesOf, everyFieldOf, newTaskOf, type DraftKind, type TaskDraft } from './taskDraft';

/** What came of saving or deleting a task from its card. */
export type EditOutcome =
	| { readonly kind: 'saved' }
	/** Somebody deleted it meanwhile. */
	| { readonly kind: 'gone' }
	/** The server did not say that it was done. */
	| { readonly kind: 'failed'; readonly status: FailedStatus };

export interface EditTaskDeps {
	readonly server: Pick<GameServer, 'createTask' | 'editTask' | 'deleteTask'>;
	readonly game: Pick<ServedGame, 'last' | 'changed'>;
}

/** Creates, changes and deletes the quests that no note asked for, and those of the notes too (H3 S12). Never rejects. */
export class EditTask {
	constructor(private readonly deps: EditTaskDeps) {}

	/** The task as this device knows it, for its card; `null` when it does not. */
	find(id: string): ServerTodo | ServerDaily | null {
		return this.deps.game.last()?.state.tasks.find((task) => task.id === id) ?? null;
	}

	/** `id` is chosen when the card opens, so saving it again after an answer that was lost makes one task. */
	create(id: string, kind: DraftKind, draft: TaskDraft): Promise<EditOutcome> {
		return this.write(async () => {
			try {
				await this.deps.server.createTask(newTaskOf(id, kind, draft));
			} catch (error) {
				if (!(error instanceof GameServerError && error.reason === 'id_taken')) throw error;
				// Nobody else has this id: it is the same task, which arrived before and was not heard of, as it was then.
				await this.deps.server.editTask(id, everyFieldOf(kind, draft));
			}
		});
	}

	async save(task: ServerTodo | ServerDaily, draft: TaskDraft): Promise<EditOutcome> {
		const changes = changesOf(task, draft);
		return Object.keys(changes).length === 0 ? { kind: 'saved' } : this.write(() => this.deps.server.editTask(task.id, changes));
	}

	async remove(id: string): Promise<EditOutcome> {
		const outcome = await this.write(() => this.deps.server.deleteTask(id));
		return outcome.kind === 'gone' ? { kind: 'saved' } : outcome;
	}

	private async write(send: () => Promise<void>): Promise<EditOutcome> {
		try {
			await send();
			return { kind: 'saved' };
		} catch (error) {
			return error instanceof GameServerError && error.kind === 'not-found' ? { kind: 'gone' } : { kind: 'failed', status: statusForFailure(error) };
		} finally {
			this.deps.game.changed();
		}
	}
}
