import type { EditOutcome, PlayOutcome } from '../../application';
import { plural, type Translator } from '../../i18n';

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
const REFUSED = {
	gone: 'quests.play.gone',
	'subtask-gone': 'quests.play.subtaskGone',
	'day-closed': 'quests.play.dayClosed',
	'before-created': 'quests.play.beforeCreated',
	direction: 'quests.play.direction',
	forbidden: 'quests.play.forbidden',
	'no-server': 'quests.play.noServer',
	'not-valid': 'quests.play.notValid',
} as const;

type Refusal = Extract<EditOutcome, { readonly kind: 'refused' }>['reason'];

/** What came of a play: what it moved, that it is still to be sent, or why it was not done. `null` for a subtask ticked, which the list already shows. */
export function playMessage(outcome: PlayOutcome, t: Translator): PlayMessage | null {
	const { play, title } = outcome;
	if (outcome.kind === 'refused') return { text: `${title}: ${refusalText(outcome.reason, t)}`, undo: null };
	if (!('day' in play)) return null;
	const { xp, gold, streak } = outcome.kind === 'played' ? outcome : { xp: 0, gold: 0, streak: 0 };
	const text = [
		`${title}: ${t(DONE[play.kind])}`,
		...(xp === 0 ? [] : [t('quests.play.xp', { xp: signed(xp) })]),
		...(gold === 0 ? [] : [t('quests.play.gold', { gold: signed(gold) })]),
		...(streak === 0 ? [] : [plural(t, 'quests.play.streak', streak)]),
		...(outcome.kind === 'waiting' ? [t('quests.play.unsent')] : []),
	].join(' · ');
	if (play.kind !== 'complete') return { text, undo: null };
	return { text, undo: { label: t('quests.play.undo'), ariaLabel: t('quests.play.undo.aria', { title }), play: { ...play, kind: 'undo' } } };
}

/** What the server refused later, when nobody was waiting for it; `null` when there is nothing to tell. */
export function refusedMessage(refused: readonly { readonly title: string; readonly reason: Refusal }[], t: Translator): PlayMessage | null {
	return refused.length === 0 ? null : { text: refused.map(({ title, reason }) => `${title}: ${refusalText(reason, t)}`).join('. '), undo: null };
}

/** Why the server does not do something, to go after a colon. */
export function refusalText(reason: Refusal, t: Translator): string {
	return t(REFUSED[reason]);
}

/** "+2", "−5" or "0". */
export function signed(amount: number): string {
	if (amount === 0) return '0';
	return `${amount > 0 ? '+' : '−'}${Math.abs(amount)}`;
}
