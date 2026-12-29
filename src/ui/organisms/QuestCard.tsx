import { useId, type KeyboardEvent, type ReactNode } from 'react';
import type { DraftKind, SkillRef, TaskDraft } from '../../application';
import { WEEKDAYS } from '../../domain';
import { plural } from '../../i18n';
import { useT } from '../i18n';

const DIFFICULTIES = ['trivial', 'easy', 'medium', 'hard'] as const;
const KINDS = ['todo', 'daily', 'habit'] as const satisfies readonly DraftKind[];
const DIRECTIONS = ['up', 'down'] as const;

export interface QuestCardProps {
	readonly kind: DraftKind;
	/** A quest that does not exist yet: its kind can be chosen, and there is nothing to delete. */
	readonly isNew: boolean;
	readonly draft: TaskDraft;
	/** The current streak of a daily, 0 for none. */
	readonly streak: number;
	/** The skills it can feed. */
	readonly skills: readonly SkillRef[];
	/** What is on its way: the buttons wait for it. */
	readonly busy: 'save' | 'delete' | null;
	/** What keeps it from being saved. */
	readonly message: string | null;
	/** It is asking whether to delete. */
	readonly asking: boolean;
	readonly onKind: (kind: DraftKind) => void;
	readonly onChange: (draft: TaskDraft) => void;
	readonly onSave: () => void;
	readonly onAsk: (asking: boolean) => void;
	readonly onDelete: () => void;
}

/**
 * The card of a quest (H3 S12), over the workspace: everything that can be said of it, in the order it is thought
 * of, one column so it fits a phone. Deleting asks in the place of the buttons.
 */
export function QuestCard({ kind, isNew, draft, streak, skills, busy, message, asking, onKind, onChange, onSave, onAsk, onDelete }: QuestCardProps) {
	const t = useT();
	const id = useId();
	// A habit moves gold and nothing else: it has no difficulty, skills or subtasks.
	const plays = kind !== 'habit';
	const change = (part: Partial<TaskDraft>): void => onChange({ ...draft, ...part });
	const setLine = (at: number, title: string): void => change({ checklist: draft.checklist.map((line, index) => (index === at ? { ...line, title } : line)) });
	const addLine = (): void => change({ checklist: [...draft.checklist, { id: null, title: '' }] });
	const onLineKey = (event: KeyboardEvent): void => {
		// Enter goes on to the next subtask instead of saving a card that is half written.
		if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
		event.preventDefault();
		addLine();
	};
	return (
		<form
			className="dromos-quest-card"
			onSubmit={(event) => {
				event.preventDefault();
				if (busy === null) onSave();
			}}
		>
			<h2 className="dromos-quest-card-title">{t(isNew ? 'questCard.new' : 'questCard.edit')}</h2>
			{streak > 0 ? <p className="dromos-quest-card-streak">{plural(t, 'quests.play.streak', streak)}</p> : null}
			<label className="dromos-field">
				<span className="dromos-field-name">{t('questCard.title')}</span>
				<input type="text" value={draft.title} maxLength={500} autoFocus={isNew} onChange={(event) => change({ title: event.target.value })} />
			</label>
			{isNew ? (
				<Picks name={t('questCard.kind')}>
					{KINDS.map((option) => (
						<Pick key={option} type="radio" group={`${id}-kind`} on={option === kind} label={t(`quests.kind.${option}`)} onPick={() => onKind(option)} />
					))}
				</Picks>
			) : null}
			{kind === 'todo' ? (
				<div className="dromos-field">
					<label className="dromos-field-name" htmlFor={`${id}-due`}>
						{t('questCard.due')}
					</label>
					<div className="dromos-field-row">
						<input type="date" id={`${id}-due`} value={draft.dueOn ?? ''} onChange={(event) => change({ dueOn: event.target.value === '' ? null : event.target.value })} />
						{draft.dueOn === null ? null : (
							<button type="button" className="dromos-btn is-small" onClick={() => change({ dueOn: null })}>
								{t('questCard.due.clear')}
							</button>
						)}
					</div>
				</div>
			) : kind === 'daily' ? (
				<Picks name={t('questCard.days')} className="dromos-picks is-week">
					{WEEKDAYS.map((day, index) => {
						// The week of the server begins on Sunday, 0.
						const number = (index + 1) % 7;
						return <Pick key={day} type="checkbox" on={draft.weekdays.includes(number)} label={t(`date.weekday.${day}`)} onPick={() => change({ weekdays: toggled(draft.weekdays, number) })} />;
					})}
				</Picks>
			) : (
				<Picks name={t('questCard.scores')}>
					{DIRECTIONS.map((direction) => (
						<Pick key={direction} type="checkbox" on={draft[direction]} label={t(`questCard.scores.${direction}`)} onPick={() => change({ [direction]: !draft[direction] })} />
					))}
				</Picks>
			)}
			{plays ? (
				<fieldset className="dromos-field">
					<legend className="dromos-field-name">{t('questCard.subtasks')}</legend>
					{draft.checklist.map((line, index) => (
						<div key={index} className="dromos-field-row">
							<input type="text" value={line.title} maxLength={500} aria-label={t('questCard.subtasks.line', { n: index + 1 })} autoFocus={line.id === null && line.title === ''} onChange={(event) => setLine(index, event.target.value)} onKeyDown={onLineKey} />
							<button type="button" className="clickable-icon dromos-field-remove" aria-label={t('questCard.subtasks.remove', { n: index + 1 })} onClick={() => change({ checklist: draft.checklist.filter((_, other) => other !== index) })}>
								<span aria-hidden="true">×</span>
							</button>
						</div>
					))}
					{draft.checklist.length < 100 ? (
						<button type="button" className="dromos-btn is-small dromos-field-add" onClick={addLine}>
							{t('questCard.subtasks.add')}
						</button>
					) : null}
				</fieldset>
			) : null}
			{plays ? (
				<Picks name={t('questCard.difficulty')}>
					{DIFFICULTIES.map((option) => (
						<Pick key={option} type="radio" group={`${id}-difficulty`} on={option === draft.difficulty} label={t(`questCard.difficulty.${option}`)} onPick={() => change({ difficulty: option })} />
					))}
				</Picks>
			) : null}
			{plays && skills.length > 0 ? (
				<Picks name={t('questCard.skills')}>
					{skills.map((skill) => (
						<Pick key={skill.id} type="checkbox" on={draft.skills.includes(skill.id)} label={skill.name} onPick={() => change({ skills: toggled(draft.skills, skill.id) })} />
					))}
				</Picks>
			) : null}
			<label className="dromos-field">
				<span className="dromos-field-name">{t('questCard.notes')}</span>
				<textarea rows={3} value={draft.notes} maxLength={20_000} onChange={(event) => change({ notes: event.target.value })} />
			</label>
			{message === null ? null : (
				<p className="dromos-quest-card-message" role="alert">
					{message}
				</p>
			)}
			{asking ? (
				<div className="dromos-quest-card-actions" role="group" aria-label={t('questCard.delete.ask')}>
					<p className="dromos-quest-card-ask">{t('questCard.delete.ask')}</p>
					<button type="button" className="dromos-btn" autoFocus onClick={() => onAsk(false)}>
						{t('questCard.cancel')}
					</button>
					<button type="button" className="dromos-btn is-primary" aria-disabled={busy !== null} onClick={() => (busy === null ? onDelete() : undefined)}>
						{t(busy === 'delete' ? 'questCard.deleting' : 'questCard.delete')}
					</button>
				</div>
			) : (
				<div className="dromos-quest-card-actions">
					{isNew ? null : (
						<button type="button" className="dromos-btn" onClick={() => onAsk(true)}>
							{t('questCard.delete')}
						</button>
					)}
					<button type="submit" className="dromos-btn is-primary" aria-disabled={busy !== null}>
						{t(busy === 'save' ? 'questCard.saving' : 'questCard.save')}
					</button>
				</div>
			)}
		</form>
	);
}

function Picks({ name, className = 'dromos-picks', children }: { readonly name: string; readonly className?: string; readonly children: ReactNode }) {
	return (
		<fieldset className="dromos-field">
			<legend className="dromos-field-name">{name}</legend>
			<div className={className}>{children}</div>
		</fieldset>
	);
}

function Pick({ type, group, on, label, onPick }: { readonly type: 'radio' | 'checkbox'; readonly group?: string; readonly on: boolean; readonly label: string; readonly onPick: () => void }) {
	return (
		<label className={on ? 'dromos-pick is-on' : 'dromos-pick'}>
			<input type={type} name={group} checked={on} onChange={onPick} />
			{label}
		</label>
	);
}

function toggled<T>(all: readonly T[], one: T): T[] {
	return all.includes(one) ? all.filter((other) => other !== one) : [...all, one];
}
