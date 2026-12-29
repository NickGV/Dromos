import { addDays, skillIdsOf, weekdayOf } from '../domain';
import type { NewServerTask, ServerChecklistItem, ServerDaily, ServerHabit, ServerState, ServerTask, ServerTodo, TaskChanges, TaskPlay, TaskWrite } from '../ports';

/**
 * The state as it will be once the server has done these writes, in order (H3 S13): what is shown until it answers.
 * One that is in the state already changes nothing. What they earn is the server's to say.
 */
export function withWrites(state: ServerState, writes: readonly TaskWrite[]): ServerState {
	return writes.reduce(withWrite, state);
}

function withWrite(state: ServerState, write: TaskWrite): ServerState {
	const { tasks, habits, today } = state;
	switch (write.kind) {
		case 'create': {
			const { task } = write;
			if ([...tasks, ...habits].some(({ id }) => id === task.id)) return state;
			return task.kind === 'habit' ? { ...state, habits: [...habits, newHabit(task, today)] } : { ...state, tasks: [...tasks, newTask(task, today)] };
		}
		case 'delete':
			return { ...state, tasks: tasks.filter(({ id }) => id !== write.taskId), habits: habits.filter(({ id }) => id !== write.taskId) };
		case 'edit':
			return { ...state, tasks: tasks.map((task) => (task.id === write.taskId ? changed(task, write.changes, today) : task)), habits: habits.map((habit) => (habit.id === write.taskId ? changedHabit(habit, write.changes) : habit)) };
		// The score of a habit changes nothing that is shown but the gold.
		case 'up':
		case 'down':
			return state;
		default:
			return { ...state, tasks: tasks.map((task) => (task.id === write.taskId ? played(task, write, today) : task)) };
	}
}

function played(task: ServerTodo | ServerDaily, play: Exclude<TaskPlay, { readonly kind: 'up' | 'down' }>, today: string): ServerTodo | ServerDaily {
	if ('itemId' in play) {
		return { ...task, checklist: task.checklist.map((item) => (item.id === play.itemId ? { ...item, done: play.kind === 'tick' } : item)) };
	}
	const done = play.kind === 'complete';
	const day = play.day === 'today' ? today : play.day;
	if (task.kind === 'todo') return { ...task, doneOn: done ? day : null };
	if (day === today) return { ...task, today: { ...task.today, done } };
	return day === addDays(today, -1) ? { ...task, yesterday: { ...task.yesterday, done } } : task;
}

function newTask(task: Exclude<NewServerTask, { readonly kind: 'habit' }>, today: string): ServerTodo | ServerDaily {
	const said = { ...recordOf(task, today), difficulty: task.difficulty ?? 'easy', skills: skillIdsOf(task.tags), checklist: itemsOf(task.checklist, []) } as const;
	if (task.kind === 'todo') return { ...said, kind: 'todo', dueOn: task.dueOn ?? null, doneOn: null };
	return { ...said, kind: 'daily', weekdays: task.weekdays, streak: 0, today: { due: task.weekdays.includes(weekdayOf(today)), done: false }, yesterday: { due: false, done: false, open: false } };
}

function newHabit(habit: Extract<NewServerTask, { readonly kind: 'habit' }>, today: string): ServerHabit {
	return { ...recordOf(habit, today), kind: 'habit', up: habit.up, down: habit.down };
}

function recordOf({ id, title, notes, tags }: NewServerTask, today: string): Omit<ServerTask, 'kind'> {
	return { id, title, notes, alias: null, tags, createdOn: today, deletedOn: null };
}

function changed(task: ServerTodo | ServerDaily, changes: TaskChanges, today: string): ServerTodo | ServerDaily {
	const { title = task.title, notes = task.notes, tags = task.tags, difficulty = task.difficulty } = changes;
	const said = { title, notes, tags, difficulty, skills: changes.tags ? skillIdsOf(tags) : task.skills, checklist: changes.checklist ? itemsOf(changes.checklist, task.checklist) : task.checklist };
	if (task.kind === 'todo') return { ...task, ...said, dueOn: changes.dueOn === undefined ? task.dueOn : changes.dueOn };
	const { weekdays } = changes;
	return weekdays ? { ...task, ...said, weekdays, today: { ...task.today, due: weekdays.includes(weekdayOf(today)) } } : { ...task, ...said };
}

function changedHabit(habit: ServerHabit, { title = habit.title, notes = habit.notes, tags = habit.tags, up = habit.up, down = habit.down }: TaskChanges): ServerHabit {
	return { ...habit, title, notes, tags, up, down };
}

/** An item that was there keeps its tick. One without an id gets it from the server, and cannot be ticked until then. */
function itemsOf(sent: readonly { readonly id?: string; readonly title: string }[], before: readonly ServerChecklistItem[]): ServerChecklistItem[] {
	return sent.map(({ id = '', title }) => ({ id, title, done: before.find((item) => item.id === id)?.done ?? false }));
}
