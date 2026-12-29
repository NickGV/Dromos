import type { ServerTask, TaskWrite, WriteRefusal } from '../ports';
import type { SyncQuests } from './SyncQuests';
import { changesOf, newTaskOf, type DraftKind, type TaskDraft } from './taskDraft';
import type { TaskOutbox } from './TaskOutbox';

/** What came of saving or deleting a task from its card. */
export type EditOutcome =
	| { readonly kind: 'saved' }
	/** It is saved on this device and goes to the server later (H3 S13). */
	| { readonly kind: 'waiting' }
	| { readonly kind: 'refused'; readonly reason: WriteRefusal };

export interface EditTaskDeps {
	readonly outbox: Pick<TaskOutbox, 'send' | 'task'>;
	readonly quests: Pick<SyncQuests, 'redraw'>;
	/** A new random id, for a subtask. */
	readonly newId: () => string;
}

/** Creates, changes and deletes quests and habits, those of the notes too (H3 S12). Never rejects. */
export class EditTask {
	constructor(private readonly deps: EditTaskDeps) {}

	/** The task as this device shows it, for its card; `null` when there is none. */
	find(id: string): ServerTask | null {
		return this.deps.outbox.task(id);
	}

	create(id: string, kind: DraftKind, draft: TaskDraft): Promise<EditOutcome> {
		const task = newTaskOf(id, kind, draft, this.deps.newId);
		return this.write({ kind: 'create', task }, task.title);
	}

	async save(task: ServerTask, draft: TaskDraft): Promise<EditOutcome> {
		const changes = changesOf(task, draft, this.deps.newId);
		return Object.keys(changes).length === 0 ? { kind: 'saved' } : this.write({ kind: 'edit', taskId: task.id, changes }, task.title);
	}

	remove({ id, title }: Pick<ServerTask, 'id' | 'title'>): Promise<EditOutcome> {
		return this.write({ kind: 'delete', taskId: id }, title);
	}

	private async write(write: TaskWrite, title: string): Promise<EditOutcome> {
		const { outbox, quests } = this.deps;
		const outcome = await outbox.send(write, title);
		quests.redraw();
		if (outcome.kind === 'refused') return { kind: 'refused', reason: outcome.reason };
		return { kind: outcome.kind === 'done' ? 'saved' : 'waiting' };
	}
}
