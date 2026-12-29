import type { TaskPlay } from '../../ports';

/** What the circle of a row does: completes it, or takes it back once it is done. `day` is the local day it is for. */
export function playOf({ id, completed }: { readonly id: string; readonly completed: boolean }, day: string): TaskPlay {
	return { kind: completed ? 'undo' : 'complete', taskId: id, day };
}

/** What the line of a subtask does. */
export function tickOf(taskId: string, { id, completed }: { readonly id: string; readonly completed: boolean }): TaskPlay {
	return { kind: completed ? 'untick' : 'tick', taskId, itemId: id };
}
