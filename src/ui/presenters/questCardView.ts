import type { DraftKind, EditOutcome, TaskDraft } from '../../application';
import { weekdayOf } from '../../domain';
import type { Translator } from '../../i18n';
import { dayMonth } from './dates';
import { refusalText } from './playMessage';

/** Why the card could not save or delete, or `null` when it did, also when it is still to be sent. */
export function editMessage(outcome: EditOutcome, t: Translator): string | null {
	return outcome.kind === 'refused' ? t('questCard.notSaved', { reason: refusalText(outcome.reason, t) }) : null;
}

/** What was done, and that the server does not know it yet when it does not. */
export function sentText(text: string, outcome: EditOutcome, t: Translator): string {
	return outcome.kind === 'waiting' ? `${text} · ${t('quests.play.unsent')}` : text;
}

/** That a quest was saved, and when it will show if that is not today. */
export function savedText(kind: DraftKind, draft: TaskDraft, today: string, t: Translator): string {
	const title = draft.title.trim();
	if (kind === 'todo' && draft.dueOn !== null && draft.dueOn > today) return t('questCard.saved.for', { title, date: dayMonth(draft.dueOn, t) });
	if (kind === 'daily' && !draft.weekdays.includes(weekdayOf(today))) return t('questCard.saved.notToday', { title });
	return t('questCard.saved', { title });
}
