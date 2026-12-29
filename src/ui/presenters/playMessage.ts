import type { FailedStatus, PlayOutcome } from '../../application';
import { plural, type Translator } from '../../i18n';
import { waitText } from './syncBanner';

/** The line under the quests after something was done with one (H3 S12). */
export interface PlayMessage {
	readonly text: string;
	/** Takes a completion back; `null` for the rest. */
	readonly undo: PlayUndo | null;
}

export interface PlayUndo {
	readonly label: string;
	readonly ariaLabel: string;
	readonly play: PlayOutcome['play'];
}

const DONE = { complete: 'quests.play.done', undo: 'quests.play.undone', up: 'quests.play.scored', down: 'quests.play.scored' } as const;
const REFUSED = { gone: 'quests.play.gone', 'day-closed': 'quests.play.dayClosed', direction: 'quests.play.direction' } as const;

/** What came of a play: what it moved, or why it was not done. `null` for a subtask ticked, which the list already shows. */
export function playMessage(outcome: PlayOutcome, t: Translator): PlayMessage | null {
	const { play, title } = outcome;
	if (outcome.kind !== 'played') return { text: `${title}: ${reasonText(outcome, t)}`, undo: null };
	if (!('day' in play)) return null;
	const { xp, gold, streak } = outcome;
	const text = [
		`${title}: ${t(DONE[play.kind])}`,
		...(xp === 0 ? [] : [t('quests.play.xp', { xp: signed(xp) })]),
		...(gold === 0 ? [] : [t('quests.play.gold', { gold: signed(gold) })]),
		...(streak === 0 ? [] : [plural(t, 'quests.play.streak', streak)]),
	].join(' · ');
	if (play.kind !== 'complete') return { text, undo: null };
	return { text, undo: { label: t('quests.play.undo'), ariaLabel: t('quests.play.undo.aria', { title }), play: { ...play, kind: 'undo' } } };
}

function reasonText(outcome: Exclude<PlayOutcome, { readonly kind: 'played' }>, t: Translator): string {
	if (outcome.kind === 'refused') return t(REFUSED[outcome.reason]);
	return failureText(outcome.status, t);
}

/** Why the server did not do something, to go after a colon. */
export function failureText(status: FailedStatus, t: Translator): string {
	switch (status.kind) {
		case 'offline':
			return t('quests.play.offline');
		case 'unauthorized':
			return t('quests.play.unauthorized');
		case 'rate-limited':
			return t('quests.play.rateLimited', { wait: waitText(status.retryAfterSeconds, t) });
		case 'error':
			return t('quests.play.error');
	}
}

/** "+2", "−5" or "0". */
export function signed(amount: number): string {
	if (amount === 0) return '0';
	return `${amount > 0 ? '+' : '−'}${Math.abs(amount)}`;
}
