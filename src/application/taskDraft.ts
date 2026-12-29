import { skillTag, type Difficulty } from '../domain';
import type { NewServerTask, ServerDaily, ServerTodo, TaskChanges } from '../ports';

/** The tasks the card of a quest makes and changes. */
export type DraftKind = 'todo' | 'daily';

/** A task as its card holds it while it is edited (H3 S12). What a kind does not use is kept and never sent. */
export interface TaskDraft {
	readonly title: string;
	readonly notes: string;
	readonly difficulty: Difficulty;
	/** The ids of the skills it feeds. */
	readonly skills: readonly string[];
	/** The day of a to-do, `null` without one. */
	readonly dueOn: string | null;
	/** The days of a daily, 0 (Sunday) to 6. */
	readonly weekdays: readonly number[];
	/** `id` is `null` on a line that is new. A line without a text is left out. */
	readonly checklist: readonly { readonly id: string | null; readonly title: string }[];
}

export function blankDraft(): TaskDraft {
	return { title: '', notes: '', difficulty: 'easy', skills: [], dueOn: null, weekdays: [0, 1, 2, 3, 4, 5, 6], checklist: [] };
}

export function draftOf(task: ServerTodo | ServerDaily): TaskDraft {
	const { title, notes, difficulty, skills, checklist } = task;
	return { title, notes, difficulty, skills, dueOn: task.kind === 'todo' ? task.dueOn : null, weekdays: task.kind === 'daily' ? task.weekdays : [], checklist: checklist.map((item) => ({ id: item.id, title: item.title })) };
}

/** What keeps a draft from being saved, or `null`. */
export function draftProblem(kind: DraftKind, { title, weekdays }: TaskDraft): 'no-title' | 'no-days' | null {
	if (title.trim() === '') return 'no-title';
	return kind === 'daily' && weekdays.length === 0 ? 'no-days' : null;
}

export function newTaskOf(id: string, kind: DraftKind, draft: TaskDraft): NewServerTask {
	const sent = { id, title: draft.title.trim(), notes: draft.notes, tags: draft.skills.map(skillTag), difficulty: draft.difficulty, checklist: linesOf(draft).map(({ title }) => title) };
	if (kind === 'daily') return { ...sent, kind, weekdays: inOrder(draft.weekdays) };
	return { ...sent, kind, ...(draft.dueOn === null ? {} : { dueOn: draft.dueOn }) };
}

/** The whole draft, to put over a task that was just created. */
export function everyFieldOf(kind: DraftKind, draft: TaskDraft): TaskChanges {
	const { title, notes, tags, checklist } = newTaskOf('', kind, draft);
	const day = kind === 'daily' ? { weekdays: inOrder(draft.weekdays) } : { dueOn: draft.dueOn };
	return { title, notes, tags, difficulty: draft.difficulty, ...day, checklist: checklist.map((line) => ({ title: line })) };
}

/** The fields the draft changes in the task; empty when it changes none. What another device changed meanwhile in the rest stays. */
export function changesOf(task: ServerTodo | ServerDaily, draft: TaskDraft): TaskChanges {
	const before = draftOf(task);
	const title = draft.title.trim();
	const checklist = linesOf(draft);
	const ofSkills = new Set(task.skills.map(skillTag));
	return {
		...(title === before.title ? {} : { title }),
		...(draft.notes === before.notes ? {} : { notes: draft.notes }),
		...(draft.difficulty === before.difficulty ? {} : { difficulty: draft.difficulty }),
		...(isSame([...draft.skills].sort(), [...before.skills].sort()) ? {} : { tags: [...task.tags.filter((tag) => !ofSkills.has(tag)), ...draft.skills.map(skillTag)] }),
		...(task.kind === 'todo' && draft.dueOn !== before.dueOn ? { dueOn: draft.dueOn } : {}),
		...(task.kind === 'daily' && !isSame(inOrder(draft.weekdays), inOrder(before.weekdays)) ? { weekdays: inOrder(draft.weekdays) } : {}),
		...(isSame(checklist, before.checklist) ? {} : { checklist: checklist.map(({ id, title: text }) => (id === null ? { title: text } : { id, title: text })) }),
	};
}

function linesOf({ checklist }: TaskDraft): TaskDraft['checklist'] {
	return checklist.map(({ id, title }) => ({ id, title: title.trim() })).filter(({ title }) => title !== '');
}

function inOrder(weekdays: readonly number[]): number[] {
	return [...weekdays].sort((a, b) => a - b);
}

function isSame(a: unknown, b: unknown): boolean {
	return JSON.stringify(a) === JSON.stringify(b);
}
