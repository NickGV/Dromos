import { readFileSync } from 'node:fs';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { weekReport } from '../../../src/domain';
import { createTranslator } from '../../../src/i18n';
import type { CardModalRequest } from '../../../src/adapters/obsidian/BookCardModal';
import { openWeekLetterCard } from '../../../src/ui/containers/weekLetter';
import { WeekLetter } from '../../../src/ui/organisms/WeekLetter';
import { WeekReportCard } from '../../../src/ui/organisms/WeekReportCard';
import { openLetterView, sealedLetterView } from '../../../src/ui/presenters/weekLetterView';
import { weekReportView } from '../../../src/ui/presenters/weekReportView';
import { kairosDay } from '../../fakes/appNotes';
import { noop, renderNothing } from './homeDeps';

const es = createTranslator('es');
const TODAY = '2026-12-28';
const LETTER = { path: 'Dromos/Letters/2026-12-20.md', start: '2026-12-20', end: '2026-12-26', body: 'Querido Nick:' };

function card(open: boolean, readMark: unknown, kairos = [kairosDay('2026-12-20', 35)]): string {
	const view = weekReportView(weekReport({ kairos, cheshbon: [] }, TODAY), TODAY, es, true);
	if (view === null) throw new Error('expected a card');
	return renderToStaticMarkup(<WeekReportCard view={view} open={open} bodyId="home-week" onToggle={noop} renderIcon={noop} letter={{ view: sealedLetterView(LETTER, readMark, es), onOpen: noop }} />);
}

// weekly-letter S7: the sealed letter at the foot of "Tu semana".
describe('WeekReportCard with a letter', () => {
	it('has the sealed letter as a button at its foot, folded and open, outside the body it hides', () => {
		for (const open of [false, true]) {
			const html = card(open, null);
			const foot = html.slice(html.indexOf('<button type="button" class="dromos-week-letter'));

			expect(html.match(/<button/g)).toHaveLength(2);
			expect(html.indexOf('dromos-week-letter')).toBeGreaterThan(html.indexOf('dromos-report-body'));
			expect(foot).toMatch(/^<button type="button" class="dromos-week-letter is-new" aria-haspopup="dialog">/);
			expect(foot).toContain('Carta de la semana');
			expect(foot).toContain('20–26 dic');
			expect(foot).toContain('De Esdras');
			expect(foot).toContain('Carta nueva');
		}
	});

	it('says "Leída" and breaks the seal once this device opened it', () => {
		const html = card(false, { start: LETTER.start, hash: 'other' });
		const view = sealedLetterView(LETTER, null, es);
		const read = renderToStaticMarkup(<WeekReportCard view={{ ...weekReportView(weekReport({ kairos: [], cheshbon: [] }, TODAY), TODAY, es, true)! }} open={false} bodyId="w" onToggle={noop} renderIcon={noop} letter={{ view: { ...view, isNew: false, state: 'Leída' }, onOpen: noop }} />);

		expect(html).toContain('dromos-week-letter-wax"');
		expect(read).toContain('class="dromos-week-letter"');
		expect(read).toContain('dromos-week-letter-wax is-broken');
		expect(read).toContain('Leída');
		expect(read).not.toContain('Carta nueva');
	});

	it('is drawn with a letter and no app notes at all, each half with its quiet line', () => {
		const html = card(true, null, []);

		expect(html).toContain('Kairos todavía no ha dejado notas en Logos.');
		expect(html).toContain('Carta de la semana');
		expect(weekReportView(weekReport({ kairos: [], cheshbon: [] }, TODAY), TODAY, es, false)).toBeNull();
		expect(weekReportView(null, TODAY, es, true)).toBeNull();
	});
});

describe('WeekLetter: the open letter', () => {
	const html = renderToStaticMarkup(<WeekLetter view={openLetterView(LETTER, es)} renderMarkdown={renderNothing} onFold={noop} />);

	it('has the title and its days on their own lines, with no "·" to hang on a phone (S9)', () => {
		expect(html).toMatch(/<h2 class="dromos-week-letter-title">Carta de Esdras<\/h2><p class="dromos-week-letter-dates">Del 20 al 26 de diciembre de 2026<\/p>/);
		expect(html).not.toContain('·');
	});

	it('renders the text as a note and folds with "Doblar la carta"', () => {
		expect(html).toContain('class="dromos-week-letter-body markdown-rendered"');
		expect(html).toMatch(/<button type="button" class="dromos-btn is-primary"[^>]*>Doblar la carta<\/button>/);
	});
});

describe('openWeekLetterCard', () => {
	function opened() {
		const requests: CardModalRequest[] = [];
		const close = vi.fn();
		const onClosed = vi.fn();
		const focus = vi.fn();
		const handle = openWeekLetterCard(
			(request) => {
				requests.push(request);
				return { show: noop, close };
			},
			openLetterView(LETTER, es),
			renderNothing,
			'es',
			() => ({ isConnected: true, focus }) as unknown as HTMLElement,
			onClosed,
		);
		const [request] = requests;
		if (!request) throw new Error('expected a modal');
		return { request, close, onClosed, focus, handle };
	}

	it('opens the letter in its own modal, named by its title and its days', () => {
		const { request } = opened();

		expect(request).toMatchObject({ label: 'Carta de Esdras. Del 20 al 26 de diciembre de 2026', lang: 'es', className: 'dromos-letter-modal' });
	});

	it('closes from "Doblar la carta", and gives the focus back to the sealed letter however it closed', () => {
		const { request, close, onClosed, focus } = opened();
		(request.content as ReactElement<{ onFold: () => void }>).props.onFold();

		expect(close).toHaveBeenCalledTimes(1);
		request.onClose();
		expect(onClosed).toHaveBeenCalledTimes(1);
		expect(focus).toHaveBeenCalledWith({ preventScroll: true });
	});
});

// S9: the mockup drew a white scrollbar on the dark letter.
describe('the letter modal styles', () => {
	const css = readFileSync(new URL('../../../styles.css', import.meta.url), 'utf8');

	it('takes its scrollbar from the palette, light and dark', () => {
		expect(css).toMatch(/\.dromos-root\.dromos-book-modal\.dromos-letter-modal \{[^}]*scrollbar-color: var\(--dromos-scrollbar\) transparent;/);
	});

	// Obsidian's `.is-phone .modal-content { overflow: auto }` would scroll the text away from its sheet and its button.
	it('scrolls the modal itself, on a phone too', () => {
		expect(css).toMatch(/\.dromos-letter-modal \.modal-content \{ flex: none; [^}]*overflow: visible; \}/);
	});
});
