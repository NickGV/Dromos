import { useEffect, useRef, useState } from 'react';
import { blankDraft, draftOf, draftProblem, type DraftKind, type EditOutcome, type EditTask, type SkillRef } from '../../application';
import type { ServerDaily, ServerTodo } from '../../ports';
import { useT } from '../i18n';
import { QuestCard } from '../organisms/QuestCard';
import { editMessage, savedText } from '../presenters/questCardView';

export interface QuestCardFormProps {
	readonly editTask: Pick<EditTask, 'create' | 'save' | 'remove'>;
	/** The quest to change, or the id of a new one. */
	readonly quest: { readonly task: ServerTodo | ServerDaily } | { readonly newId: string };
	readonly skills: readonly SkillRef[];
	readonly today: string;
	/** It was saved or deleted; `text` says which. */
	readonly onDone: (text: string) => void;
	/** It could not be saved or deleted, and the card is closed already: nobody would see it said there. */
	readonly onUnsaved: (text: string) => void;
}

/** Holds the draft of a quest while its card is open, and saves or deletes it (H3 S12). Closing the card drops the draft. */
export function QuestCardForm({ editTask, quest, skills, today, onDone, onUnsaved }: QuestCardFormProps) {
	const t = useT();
	const task = 'task' in quest ? quest.task : null;
	const [kind, setKind] = useState<DraftKind>(task?.kind ?? 'todo');
	const [draft, setDraft] = useState(() => (task ? draftOf(task) : blankDraft()));
	const [busy, setBusy] = useState<'save' | 'delete' | null>(null);
	const [message, setMessage] = useState<string | null>(null);
	const [asking, setAsking] = useState(false);
	const mounted = useRef(true);
	useEffect(() => {
		mounted.current = true;
		return () => void (mounted.current = false);
	}, []);

	const run = async (what: 'save' | 'delete', write: () => Promise<EditOutcome>, done: string): Promise<void> => {
		setBusy(what);
		setMessage(null);
		const outcome = await write();
		const failure = editMessage(outcome, t);
		if (failure === null) return onDone(done);
		if (!mounted.current) return onUnsaved(failure);
		setBusy(null);
		setAsking(false);
		setMessage(failure);
	};
	const save = (): void => {
		const problem = draftProblem(kind, draft);
		// A daily that was paused, with no days, can be changed in the rest.
		if (problem === 'no-title' || (problem === 'no-days' && !(task?.kind === 'daily' && task.weekdays.length === 0))) {
			setMessage(t(problem === 'no-title' ? 'questCard.noTitle' : 'questCard.noDays'));
			return;
		}
		void run('save', () => (task ? editTask.save(task, draft) : editTask.create('newId' in quest ? quest.newId : '', kind, draft)), savedText(kind, draft, today, t));
	};

	return (
		<QuestCard
			kind={kind}
			isNew={task === null}
			draft={draft}
			streak={task?.kind === 'daily' ? task.streak : 0}
			skills={skills}
			busy={busy}
			message={message}
			asking={asking}
			onKind={setKind}
			onChange={setDraft}
			onSave={save}
			onAsk={setAsking}
			onDelete={() => void (task && run('delete', () => editTask.remove(task.id), t('questCard.deleted', { title: task.title })))}
		/>
	);
}
