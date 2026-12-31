import { addDays, selectTodaysQuests, skillTag, weekdayOf, type Checklist, type Quest } from '../domain';
import type { ServerChecklistItem, ServerDaily, ServerState, ServerTodo } from '../ports';
import type { HabitToScore } from './QuestState';

/**
 * A state of the server read as of `today` (H3 S6). One of an earlier day, which is what the device remembers until
 * the server answers, starts the day again: the to-dos done then leave, and of the dailies only yesterday is known.
 */
export function stateOn(state: ServerState, today: string): ServerState {
	if (state.today === today) return state;
	const isOfYesterday = addDays(state.today, 1) === today;
	const tasks = state.tasks.flatMap((task): (ServerTodo | ServerDaily)[] => {
		if (task.kind === 'todo') return task.doneOn === null ? [task] : [];
		const yesterday = isOfYesterday ? { ...task.today, open: true } : { due: false, done: false, open: false };
		return [{ ...task, today: { due: task.weekdays.includes(weekdayOf(today)), done: false }, yesterday }];
	});
	return { ...state, today, tasks };
}

/** The quests of the day of a state. */
export function questsOn(state: ServerState): Quest[] {
	// One done on an earlier day is here only while the server has not heard of it (S13).
	const tasks = state.tasks.filter((task) => task.kind === 'daily' || task.doneOn === null || task.doneOn >= state.today);
	return selectTodaysQuests(
		tasks.map((task) => (task.kind === 'daily' ? questOfDaily(task, task.today) : questOfTodo(task))),
		state.today,
	);
}

/** The dailies of the day before that were left undone and can still be marked (H3 S12). */
export function questsOfYesterday(state: ServerState): Quest[] {
	return state.tasks.flatMap((task) => (task.kind === 'daily' && task.yesterday.due && !task.yesterday.done && task.yesterday.open ? [questOfDaily(task, task.yesterday)] : []));
}

/** The habits, with the gold the rules give and take for each. */
export function habitsOf({ habits, rules }: ServerState): HabitToScore[] {
	const { habit: gold } = rules.gold;
	return habits.map(({ id, title, up, down }) => ({ id, title, up: up ? gold.up : null, down: down ? gold.down : null }));
}

/** The subtasks of a task, counted; nothing when it has none. */
export function checklistOf(items: readonly ServerChecklistItem[]): { readonly checklist?: Checklist } {
	if (items.length === 0) return {};
	return { checklist: { done: items.filter((item) => item.done).length, total: items.length, items: items.map(({ id, title, done }) => ({ ...(id === '' ? {} : { id }), title, completed: done })) } };
}

function questOfDaily(daily: ServerDaily, { due, done }: { readonly due: boolean; readonly done: boolean }): Quest {
	return { ...questOf(daily), type: 'daily', completed: done, dueToday: due, dueDate: null };
}

function questOfTodo(todo: ServerTodo): Quest {
	return { ...questOf(todo), type: 'todo', completed: todo.doneOn !== null, dueToday: false, dueDate: todo.dueOn };
}

function questOf({ id, title, skills, checklist }: ServerDaily | ServerTodo) {
	return { id, title, skillTags: skills.map(skillTag), ...checklistOf(checklist) };
}
