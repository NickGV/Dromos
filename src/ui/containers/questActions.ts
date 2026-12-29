import type { DraftKind, SkillEntry, SkillRef } from '../../application';
import type { TaskPlay } from '../../ports';
import type { QuestFilter } from '../presenters/questListView';

/** What the circle of a row does: completes it, or takes it back once it is done. `day` is the local day it is for. */
export function playOf({ id, completed }: { readonly id: string; readonly completed: boolean }, day: string): TaskPlay {
	return { kind: completed ? 'undo' : 'complete', taskId: id, day };
}

/** What the line of a subtask does. */
export function tickOf(taskId: string, { id, completed }: { readonly id: string; readonly completed: boolean }): TaskPlay {
	return { kind: completed ? 'untick' : 'tick', taskId, itemId: id };
}

/** The skills a quest can feed, by name: those with a note, and any it feeds already. */
export function skillChoices(skills: readonly SkillEntry[] | null, fed: readonly string[]): SkillRef[] {
	const known = (skills ?? []).map(({ skill }) => ({ id: skill.id, name: skill.name }));
	const others = fed.filter((id) => !known.some((skill) => skill.id === id)).map((id) => ({ id, name: id }));
	return [...known, ...others].sort((a, b) => a.name.localeCompare(b.name));
}

/** The kind a new quest starts as: that of the filter it is made from. */
export function newKindOf(filter: QuestFilter): DraftKind {
	if (filter === 'dailies') return 'daily';
	return filter === 'habits' ? 'habit' : 'todo';
}
