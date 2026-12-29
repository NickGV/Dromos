import { selectTodaysQuests, skillTag, weekdayOf, type Checklist, type Quest } from '../domain';
import type { ServerChecklistItem, ServerDaily, ServerState, ServerTodo } from '../ports';

/**
 * The quests of `today` in a state of the server (H3 S6). A state of an earlier day, which is what the device
 * remembers until the server answers, is read as of today: its dailies start again.
 */
export function questsOn(state: ServerState, today: string): Quest[] {
	const isOfToday = state.today === today;
	return selectTodaysQuests(
		state.tasks.map((task) => (task.kind === 'daily' ? questOfDaily(task, today, isOfToday) : questOfTodo(task))),
		today,
	);
}

/** The subtasks of a task, counted; nothing when it has none. */
export function checklistOf(items: readonly ServerChecklistItem[]): { readonly checklist?: Checklist } {
	if (items.length === 0) return {};
	return { checklist: { done: items.filter((item) => item.done).length, total: items.length, items: items.map(({ title, done }) => ({ title, completed: done })) } };
}

function questOfDaily(daily: ServerDaily, today: string, isOfToday: boolean): Quest {
	const { due, done } = isOfToday ? daily.today : { due: daily.weekdays.includes(weekdayOf(today)), done: false };
	return { ...questOf(daily), type: 'daily', completed: done, dueToday: due, dueDate: null };
}

function questOfTodo(todo: ServerTodo): Quest {
	return { ...questOf(todo), type: 'todo', completed: todo.doneOn !== null, dueToday: false, dueDate: todo.dueOn };
}

function questOf({ id, title, skills, checklist }: ServerDaily | ServerTodo) {
	return { id, title, skillTags: skills.map(skillTag), ...checklistOf(checklist) };
}
