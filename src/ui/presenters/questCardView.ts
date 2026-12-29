import type { DraftKind, EditOutcome, TaskDraft } from '../../application';
import { weekdayOf } from '../../domain';
import type { Translator } from '../../i18n';
import { dayMonth } from './dates';
import { failureText } from './playMessage';

/** Why the card could not save or delete, or `null` when it did. */
export function editMessage(outcome: EditOutcome, t: Translator): string | null {
	if (outcome.kind === 'saved') return null;
	return t('questCard.notSaved', { reason: outcome.kind === 'gone' ? t('quests.play.gone') : failureText(outcome.status, t) });
}

/** That a quest was saved, and when it will show if that is not today. */
export function savedText(kind: DraftKind, draft: TaskDraft, today: string, t: Translator): string {
	const title = draft.title.trim();
	if (kind === 'todo' && draft.dueOn !== null && draft.dueOn > today) return t('questCard.saved.for', { title, date: dayMonth(draft.dueOn, t) });
	if (kind === 'daily' && !draft.weekdays.includes(weekdayOf(today))) return t('questCard.saved.notToday', { title });
	return t('questCard.saved', { title });
}
