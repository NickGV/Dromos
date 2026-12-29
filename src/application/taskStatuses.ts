import type { Checklist } from '../domain';
import { isTaskId, type ServerTask } from '../ports';
import { checklistOf } from './servedQuests';

/** What the game says about the task a note links (H3 S9). `checklist` is there only when it has subtasks (missions S2). */
export type TaskStatus =
	| { readonly kind: 'open'; readonly checklist?: Checklist }
	| { readonly kind: 'completed'; readonly completedOn: string; readonly checklist?: Checklist }
	/** The one a campaign habit builds: its current streak, which one missed day sends back to zero. */
	| { readonly kind: 'daily'; readonly streak: number }
	/** It was deleted without being done, or the server never had it. */
	| { readonly kind: 'deleted' }
	/** Its id is not the id of a task, so it is never asked for. */
	| { readonly kind: 'missing' };

/** The status of each id a note links, with the ids as the notes write them; one `tasks` does not tell about is left out. */
export function taskStatuses(ids: readonly string[], tasks: ReadonlyMap<string, ServerTask | null>): ReadonlyMap<string, TaskStatus> {
	const statuses = new Map<string, TaskStatus>();
	for (const id of ids) {
		const task = tasks.get(taskIdOf(id));
		if (!isTaskId(id)) statuses.set(id, { kind: 'missing' });
		else if (task !== undefined) statuses.set(id, statusOf(task));
	}
	return statuses;
}

/** The id as the server writes it. */
export function taskIdOf(id: string): string {
	return id.toLowerCase();
}

function statusOf(task: ServerTask | null): TaskStatus {
	if (task === null) return { kind: 'deleted' };
	// A to-do that was done stays done, whatever happens to it later: sending it again would pay it twice (ADR-021).
	if (task.kind === 'todo' && task.doneOn !== null) return { kind: 'completed', completedOn: task.doneOn, ...checklistOf(task.checklist) };
	if (task.deletedOn !== null) return { kind: 'deleted' };
	switch (task.kind) {
		case 'daily':
			return { kind: 'daily', streak: task.streak };
		case 'todo':
			return { kind: 'open', ...checklistOf(task.checklist) };
		case 'habit':
			return { kind: 'open' };
	}
}
