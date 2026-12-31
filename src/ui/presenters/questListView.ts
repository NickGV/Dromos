import type { HabitToScore, QuestPrice, SkillRef } from '../../application';
import { isMission, type Checklist, type Quest } from '../../domain';
import { plural, type Translator } from '../../i18n';
import { limitRows, type ListToggleView } from './listLimit';
import { subtasksView, type SubtasksView } from './missionView';
import { signed } from './playMessage';

/** Whether a to-do is late or due today. */
export type DueTone = 'overdue' | 'today';

/** One quest row as `QuestList` renders it. */
export interface QuestRowView {
	readonly id: string;
	readonly title: string;
	/** Completed dailies are shown struck through. */
	readonly completed: boolean;
	/** To-dos with a date up to today; `null` for dailies and undated to-dos. */
	readonly due: { readonly tone: DueTone; readonly label: string } | null;
	/** The XP each ledger row of its completion pays (game-ui S6); `null` while the game has not priced the task. */
	readonly xp: number | null;
	/** The skills that XP goes to; empty when the task has none or is not priced yet. */
	readonly skills: readonly SkillRef[];
	/** Its subtasks, however few: enough of them make it a mission (missions S1). */
	readonly checklist?: Checklist;
}

/** Today's quests split for the list (S8): dailies first, then to-dos. */
export interface QuestListView {
	readonly dailies: readonly QuestRowView[];
	readonly todos: readonly QuestRowView[];
	/** Shown instead of the list when there is nothing to show, else `null`. */
	readonly emptyText: string | null;
}

/**
 * Splits the session's quests for the list, keeping source order (the task source
 * already sorted them). `quests` is `null` before the first sync. `today` is
 * `Clock.today()`, so to-do labels follow the current day, not the sync day.
 * `prices` is the game's `questPrices` by task id; without it no row has a price.
 */
export function questListView(quests: readonly Quest[] | null, today: string, t: Translator, prices?: ReadonlyMap<string, QuestPrice>): QuestListView {
	if (quests === null) {
		return { dailies: [], todos: [], emptyText: t('quests.empty.beforeSync') };
	}
	return {
		dailies: quests.filter((quest) => quest.type === 'daily').map((quest) => row(quest, null, prices)),
		todos: quests.filter((quest) => quest.type === 'todo').map((quest) => row(quest, quest.completed ? null : dueOf(quest.dueDate, today, t), prices)),
		emptyText: quests.length === 0 ? t('quests.empty.none') : null,
	};
}

function row(quest: Quest, due: QuestRowView['due'], prices: ReadonlyMap<string, QuestPrice> | undefined): QuestRowView {
	const price = prices?.get(quest.id);
	const view = { id: quest.id, title: quest.title, completed: quest.completed, due, xp: price?.xp ?? null, skills: price?.skills ?? [] };
	return quest.checklist ? { ...view, checklist: quest.checklist } : view;
}

// ISO dates compare as plain strings; future dates get no label.
function dueOf(dueDate: string | null, today: string, t: Translator): QuestRowView['due'] {
	if (dueDate === null || dueDate > today) return null;
	return dueDate < today ? { tone: 'overdue', label: t('quests.due.overdue') } : { tone: 'today', label: t('quests.due.today') };
}

/** One chip under a quest's title (game-ui S6). */
export type QuestChipView =
	| { readonly kind: 'type' | 'mission' | 'skill' | 'xp'; readonly label: string }
	| { readonly kind: 'due'; readonly label: string; readonly tone: DueTone };

/** One row of today's quests panel: the drawn circle, the title and its chips. */
export interface QuestPanelRowView {
	readonly id: string;
	readonly title: string;
	readonly completed: boolean;
	/** The kind, "Mission · 2/5" for a mission, each skill, "+X XP" when priced and the due label, in that order. */
	readonly chips: readonly QuestChipView[];
	/** The toggle of a quest with subtasks and, once open, the subtasks (missions S5, H3 S12); absent on one without. */
	readonly subtasks?: SubtasksView;
}

/** One habit, with a button for each way it can be scored. */
export interface HabitRowView {
	readonly id: string;
	readonly title: string;
	/** A score of it is on its way: its buttons wait, since a score cannot be taken back. */
	readonly busy: boolean;
	/** `text` is the gold it moves; `label` says of which habit. */
	readonly scores: readonly { readonly direction: 'up' | 'down'; readonly text: string; readonly label: string }[];
}

/**
 * Today's quests as one panel (game-ui S6): a header line about the dailies, then one list,
 * dailies first. Only dailies are counted: they are what the day asks for, and to-dos have their own time.
 */
export interface QuestPanelView {
	/** "2 of 3 dailies done"; `null` without dailies. */
	readonly doneText: string | null;
	/** "+15 XP to earn", "Day complete" once every daily is done; `null` while nothing is priced or without dailies. */
	readonly gainText: string | null;
	/** Every daily is done: the panel says "Day complete" and the scene lights a campfire (game-ui S17). */
	readonly dayComplete: boolean;
	readonly rows: readonly QuestPanelRowView[];
	readonly emptyText: string | null;
	/** "View more (N)" or "View less", only on a list longer than `QUEST_LIMIT` (missions S3, home-fit S3). */
	readonly more?: ListToggleView;
	/** The filters above the panel (missions S6); absent while there is no quest to filter. */
	readonly filters?: QuestFiltersView;
	/** What was left from yesterday and can still be marked (H3 S12); absent when there is nothing. */
	readonly yesterday?: { readonly title: string; readonly note: string; readonly rows: readonly QuestPanelRowView[] };
	/** "2 changes wait for your server" (H3 S13); absent when none does. */
	readonly waiting?: string;
	/** The habits, in the place of the rows, while their filter is chosen (H3 S12). */
	readonly habits?: readonly HabitRowView[];
	/** "No quests of this kind today", only when the chosen filter leaves no row. */
	readonly filteredEmptyText?: string;
}

/** The rows today's quests fold to (home-fit S3: four, so the home screen fits one view; missions S3 had six). */
export const QUEST_LIMIT = 4;

/** The filters above today's quests (missions S6), by the kind of task: a mission is also a to-do or a daily. */
export type QuestFilter = 'all' | 'missions' | 'todos' | 'dailies' | 'habits';
export const QUEST_FILTERS: readonly QuestFilter[] = ['all', 'missions', 'todos', 'dailies', 'habits'];

export interface QuestFilterView {
	readonly id: QuestFilter;
	readonly label: string;
	/** How many of today's quests it shows. */
	readonly count: number;
	readonly selected: boolean;
}

export interface QuestFiltersView {
	/** The group's accessible name. */
	readonly label: string;
	readonly options: readonly QuestFilterView[];
}

/** What the reader chose on the panel; every choice starts off on each open of the view. */
export interface QuestPanelOptions {
	/** The long list is expanded; folded, it shows `QUEST_LIMIT` rows (missions S3, home-fit S3). */
	readonly expanded?: boolean;
	/** Ids of the quests whose subtasks are open (missions S5). */
	readonly openMissions?: ReadonlySet<string>;
	/** The filter chosen above the list; All by default (missions S6). The header ignores it. */
	readonly filter?: QuestFilter;
	/** The quest touched last: a folded list keeps it in sight, so its check is seen (H3 S12). */
	readonly touched?: string;
	/** The dailies left from yesterday (H3 S12). */
	readonly yesterday?: QuestListView;
	/** The habits, which are of no day: they show only under their own filter (H3 S12). */
	readonly habits?: readonly HabitToScore[];
	/** How many changes made here the server does not know yet (H3 S13). */
	readonly waiting?: number;
	/** The id of the habit whose score is on its way. */
	readonly scoring?: string | null;
}

export function questPanelView(list: QuestListView, t: Translator, options: QuestPanelOptions = {}): QuestPanelView {
	const { expanded = false, openMissions = new Set<string>(), touched, yesterday, habits = [], scoring = null, waiting = 0 } = options;
	const filter = options.filter === 'habits' && habits.length === 0 ? 'all' : (options.filter ?? 'all');
	const entries: QuestEntry[] = [...list.dailies.map((quest) => ({ quest, kind: 'quests.kind.daily' as const })), ...list.todos.map((quest) => ({ quest, kind: 'quests.kind.todo' as const }))];
	const filtered = entries.filter((entry) => kept(entry, filter)).map((entry) => panelRow(entry.quest, entry.kind, t, openMissions.has(entry.quest.id)));
	const { rows, more } = limitRows(filtered, expanded, t, (row) => row.completed && row.id !== touched, QUEST_LIMIT);
	const hasQuests = list.emptyText === null;
	const showsHabits = filter === 'habits';
	const emptyText = showsHabits ? null : list.emptyText;
	const shown = {
		rows,
		...(more ? { more } : {}),
		...(hasQuests || habits.length > 0 ? { filters: filtersView(entries, habits.length, filter, t) } : {}),
		...(waiting > 0 ? { waiting: plural(t, 'quests.waiting', waiting) } : {}),
		...(showsHabits ? { habits: habits.map((habit) => habitRow(habit, habit.id === scoring, t)) } : {}),
		...(hasQuests && !showsHabits && filtered.length === 0 ? { filteredEmptyText: t('quests.filter.empty') } : {}),
		...(yesterday && yesterday.dailies.length > 0 ? { yesterday: { title: t('quests.yesterday.title'), note: t('quests.yesterday.note'), rows: yesterday.dailies.map((row) => panelRow(row, 'quests.kind.daily', t, openMissions.has(row.id))) } } : {}),
	};
	if (list.dailies.length === 0) return { doneText: null, gainText: null, dayComplete: false, ...shown, emptyText };
	const pending = list.dailies.filter((row) => !row.completed);
	const gain = pending.reduce((sum, row) => sum + (row.xp ?? 0), 0);
	return {
		doneText: t('quests.header.done', { done: list.dailies.length - pending.length, total: list.dailies.length }),
		gainText: pending.length === 0 ? t('quests.header.complete') : gain > 0 ? t('quests.header.gain', { xp: gain }) : null,
		dayComplete: pending.length === 0,
		...shown,
		emptyText,
	};
}

type QuestKindKey = 'quests.kind.daily' | 'quests.kind.todo';

interface QuestEntry {
	readonly quest: QuestRowView;
	readonly kind: QuestKindKey;
}

function kept({ quest, kind }: QuestEntry, filter: QuestFilter): boolean {
	if (filter === 'missions') return isMission(quest.checklist);
	if (filter === 'todos') return kind === 'quests.kind.todo';
	if (filter === 'dailies') return kind === 'quests.kind.daily';
	return filter === 'all';
}

function filtersView(entries: readonly QuestEntry[], habits: number, filter: QuestFilter, t: Translator): QuestFiltersView {
	return {
		label: t('quests.filter.label'),
		options: QUEST_FILTERS.filter((id) => id !== 'habits' || habits > 0).map((id) => ({ id, label: t(`quests.filter.${id}`), count: id === 'habits' ? habits : entries.filter((entry) => kept(entry, id)).length, selected: id === filter })),
	};
}

function habitRow({ id, title, up, down }: HabitToScore, busy: boolean, t: Translator): HabitRowView {
	const score = (direction: 'up' | 'down', gold: number) => ({ direction, text: signed(gold), label: `${title}: ${t('quests.play.gold', { gold: signed(gold) })}` });
	return { id, title, busy, scores: [...(down === null ? [] : [score('down', -down)]), ...(up === null ? [] : [score('up', up)])] };
}

function panelRow(row: QuestRowView, kind: QuestKindKey, t: Translator, open: boolean): QuestPanelRowView {
	const chips: QuestChipView[] = [{ kind: 'type', label: t(kind) }];
	if (isMission(row.checklist)) chips.push({ kind: 'mission', label: t('quests.mission', { done: row.checklist.done, total: row.checklist.total }) });
	chips.push(...row.skills.map((skill) => ({ kind: 'skill' as const, label: skill.name })));
	if (row.xp !== null) chips.push({ kind: 'xp', label: t('quests.xp', { xp: row.xp }) });
	if (row.due) chips.push({ kind: 'due', label: row.due.label, tone: row.due.tone });
	const subtasks = subtasksView(row.checklist, open, row.title, t);
	return subtasks ? { id: row.id, title: row.title, completed: row.completed, chips, subtasks } : { id: row.id, title: row.title, completed: row.completed, chips };
}
