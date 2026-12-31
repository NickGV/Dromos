import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { blankDraft, type TaskDraft } from '../../../src/application';
import { createTranslator } from '../../../src/i18n';
import { I18nProvider } from '../../../src/ui/i18n';
import { QuestCard, type QuestCardProps } from '../../../src/ui/organisms/QuestCard';
import { editMessage, savedText, sentText } from '../../../src/ui/presenters/questCardView';

const en = createTranslator('en');
const es = createTranslator('es');
const noop = () => undefined;
const card = (props: Partial<QuestCardProps> = {}, t = en) =>
	renderToStaticMarkup(
		<I18nProvider t={t}>
			<QuestCard kind="todo" isNew draft={blankDraft()} streak={0} skills={[]} busy={null} message={null} asking={false} onKind={noop} onChange={noop} onSave={noop} onAsk={noop} onDelete={noop} {...props} />
		</I18nProvider>,
	);
const checked = (html: string) => [...html.matchAll(/<label class="dromos-pick is-on">.*?<\/label>/g)].map(([label]) => label.replace(/<[^>]*>/g, ''));

describe('QuestCard (H3 S12)', () => {
	it('asks for the kind and the day of a new to-do, and offers no way to delete it', () => {
		const html = card();

		expect(html).toContain('<h2 class="dromos-quest-card-title">New quest</h2>');
		expect(html).toMatch(/<input type="date"[^>]*value=""/);
		expect(checked(html)).toEqual(['To-do', 'Easy']);
		expect(html).not.toContain('Delete');
	});

	it('asks for the days of a daily, the week from Monday', () => {
		const html = card({ kind: 'daily', draft: { ...blankDraft(), weekdays: [1, 0] } });

		expect(html).not.toContain('type="date"');
		expect(checked(html)).toEqual(['Daily', 'Mon', 'Sun', 'Easy']);
	});

	it('asks a habit only how it is scored', () => {
		const html = card({ kind: 'habit', skills: [{ id: 'lector', name: 'Reader' }] });

		expect(checked(html)).toEqual(['Habit', 'For (+)']);
		expect(html).toContain('Against (−)');
		expect(html).not.toMatch(/Reader|Difficulty|Subtasks|type="date"/);
	});

	it('shows a quest that exists with its streak and its subtasks, and does not change its kind', () => {
		const draft: TaskDraft = { ...blankDraft(), title: 'Read', checklist: [{ id: 'a', title: 'Chapter 1' }], skills: ['lector'] };
		const html = card({ kind: 'daily', isNew: false, draft, streak: 4, skills: [{ id: 'lector', name: 'Reader' }, { id: 'atleta', name: 'Athlete' }] });

		expect(html).toContain('Edit quest');
		expect(html).toContain('streak of 4 days');
		expect(html).toContain('value="Chapter 1"');
		expect(html).toContain('aria-label="Remove subtask 1"');
		expect(checked(html)).toContain('Reader');
		expect(checked(html)).not.toContain('Daily');
		expect(html).toContain('Delete');
	});

	it('asks before deleting', () => {
		const html = card({ isNew: false, asking: true }, es);

		expect(html).toContain('¿Borrar esta quest? Lo que ganaste con ella se queda.');
		expect(html).toContain('Cancelar');
		expect(html).not.toContain('Guardar');
	});

	it('says what kept it from being saved, and that it is saving', () => {
		expect(card({ message: 'Write a title' })).toContain('<p class="dromos-quest-card-message" role="alert">Write a title</p>');
		expect(card({ busy: 'save' })).toMatch(/aria-disabled="true"[^>]*>Saving…/);
	});
});

describe('editMessage and savedText (H3 S12)', () => {
	it('say why it was not saved', () => {
		expect(editMessage({ kind: 'refused', reason: 'gone' }, en)).toBe('Not saved: it is not on your server any more');
		expect(editMessage({ kind: 'refused', reason: 'not-valid' }, es)).toBe('No se guardó: tu servidor no lo acepta');
		expect(editMessage({ kind: 'waiting' }, es)).toBeNull();
	});

	it('say that what was saved is still to be sent (H3 S13)', () => {
		expect(sentText('Run: saved', { kind: 'waiting' }, en)).toBe('Run: saved · not sent yet');
		expect(sentText('Run: saved', { kind: 'saved' }, en)).toBe('Run: saved');
	});

	it('say where a quest that is not of today went', () => {
		const draft = { ...blankDraft(), title: ' Run ' };
		// 2026-11-10 is a Tuesday.
		expect(savedText('todo', draft, '2026-11-10', en)).toBe('Run: saved');
		expect(savedText('todo', { ...draft, dueOn: '2026-11-10' }, '2026-11-10', en)).toBe('Run: saved');
		expect(savedText('todo', { ...draft, dueOn: '2026-11-20' }, '2026-11-10', en)).toMatch(/^Run: saved for .*20/);
		expect(savedText('daily', { ...draft, weekdays: [1] }, '2026-11-10', es)).toBe('Run: guardada, hoy no toca');
	});
});
