import type { Checklist, Subtask } from '../../domain';
import type { Translator } from '../../i18n';

/** The toggle of a task with subtasks and, once open, the subtasks (missions S5). */
export interface SubtasksView {
	readonly open: boolean;
	/** "Show the subtasks of <title>" or "Hide …": the toggle's accessible name. */
	readonly toggleLabel: string;
	/** Every subtask in order while open; empty while folded. */
	readonly items: readonly Subtask[];
}

/** The subtasks of a task, however few, folded or open; `undefined` when it has none or their titles are unknown. */
export function subtasksView(checklist: Checklist | undefined, open: boolean, title: string, t: Translator): SubtasksView | undefined {
	if (checklist === undefined || checklist.total === 0 || checklist.items === undefined) return undefined;
	return open
		? { open: true, toggleLabel: t('mission.subtasks.hide', { title }), items: checklist.items }
		: { open: false, toggleLabel: t('mission.subtasks.show', { title }), items: [] };
}
