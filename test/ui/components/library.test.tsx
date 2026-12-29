import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { CampaignSnapshot } from '../../../src/application';
import { NO_SCENE_ART, type Book } from '../../../src/domain';
import { createTranslator } from '../../../src/i18n';
import type { ReflectionText } from '../../../src/ports';
import { MarkdownBlock, type MarkdownRender } from '../../../src/ui/atoms/MarkdownBlock';
import { AlcoveButton } from '../../../src/ui/molecules/AlcoveButton';
import { DeskScroll } from '../../../src/ui/molecules/DeskScroll';
import { HabitRow } from '../../../src/ui/molecules/HabitRow';
import { ShelfScrollButton } from '../../../src/ui/molecules/ShelfScrollButton';
import { BookCard, type BookCardBusy } from '../../../src/ui/organisms/BookCard';
import { LibraryRoom } from '../../../src/ui/organisms/LibraryRoom';
import { LibraryShelf } from '../../../src/ui/organisms/LibraryShelf';
import { bookCardView, type BookCardActions } from '../../../src/ui/presenters/bookCardView';
import { I18nProvider } from '../../../src/ui/i18n';
import { libraryHabitsView, libraryRoomView, libraryShelfView, shelfId } from '../../../src/ui/presenters/libraryView';
import { sceneArtView } from '../../../src/ui/presenters/sceneArtView';
import { area, habit } from '../../domain/campaign/campaignFixtures';
import { aBook, aReflection } from '../../fakes/books';
import { clickOf, componentsOf, elementsOf } from './elements';
import { noop, renderNothing } from './homeDeps';

const en = createTranslator('en');
const es = createTranslator('es');
const TODAY = '2026-11-09';
const FULL = aReflection(['about', 'kept', 'changes', 'connects']);

const book = (title: string, overrides: Partial<Book> = {}): Book => aBook({ path: `Bibliotheke/${title}.md`, title, author: null, ...overrides });

const LIBRARY: readonly Book[] = [
	book('Mero cristianismo', { author: 'C. S. Lewis', shelf: 'Teología', status: 'active', started: '2026-10-28' }),
	book('El costo del discipulado', { author: 'Dietrich Bonhoeffer', shelf: 'Teología' }),
	book('El conocimiento del Dios santo', { author: 'A. W. Tozer', shelf: 'Teología', status: 'completed', reflection: FULL }),
	book('Confesiones', { shelf: 'Teología', status: 'paused' }),
	book('Programación pragmática', { shelf: 'Programación', status: 'completed' }),
	book('Hábitos atómicos', { author: 'James Clear' }),
	book('Un libro guardado', { shelf: 'Historia', status: 'archived' }),
];

const room = (books: readonly Book[] = LIBRARY, t = es) => renderToStaticMarkup(<LibraryRoom view={libraryRoomView(books, TODAY, t)} onOpenShelf={noop} onOpenCard={noop} />);
const shelf = (name: string | null, t = es) => {
	const view = libraryShelfView(LIBRARY, shelfId(name), TODAY, t);
	if (!view) throw new Error(`no shelf ${String(name)}`);
	return renderToStaticMarkup(<LibraryShelf view={view} onOpenCard={noop} />);
};
const card = (entry: Book, actions: BookCardActions = { start: true, finish: true }, busy: BookCardBusy = null, t = es, reflection: ReflectionText | null = null) =>
	renderToStaticMarkup(<BookCard view={bookCardView(entry, TODAY, t, actions, reflection)} busy={busy} onStart={noop} onFinish={noop} onOpenNote={noop} renderMarkdown={renderNothing} />);

/** The visible text of every `<button>`, tags stripped. */
const buttonTexts = (html: string): string[] => [...html.matchAll(/<button[^>]*>(.*?)<\/button>/g)].map((match) => (match[1] ?? '').replace(/<[^>]+>/g, '').trim());
/** The accessible name of every `<button>` that has an aria-label. */
const buttonNames = (html: string): string[] => [...html.matchAll(/<button[^>]*aria-label="([^"]*)"/g)].map((match) => match[1] ?? '');
/** The `data-layer` of each layer of the scene `scene`, in document order. */
const layersOf = (html: string, scene: string): string[] => {
	const start = html.indexOf(`data-scene="${scene}"`);
	if (start < 0) return [];
	return [...html.slice(start).matchAll(/data-layer="(\w+)"/g)].slice(0, 3).map((match) => match[1] ?? '');
};

describe('LibraryRoom: the reading room (M7 S5)', () => {
	it('opens with the summary line, paused books counted at its end', () => {
		expect(room()).toMatch(/<p class="dromos-library-summary">1 leyendo · 2 pendientes · 2 terminados · 1 en pausa<\/p>/);
	});

	it('neither shows nor counts an archived book', () => {
		const html = room();
		expect(html).not.toContain('Un libro guardado');
		expect(html).not.toContain('Historia');
	});

	it('draws one alcove per shelf as one button, its name and its count on their own lines', () => {
		const html = room();

		expect(buttonNames(html).filter((name) => name.startsWith('Abrir el estante'))).toEqual(['Abrir el estante Programación, 1 libro', 'Abrir el estante Teología, 4 libros', 'Abrir el estante Sin estante, 1 libro']);
		expect(html).toMatch(/<span class="dromos-alcove-name">Teología<\/span><span class="dromos-alcove-count">4 libros<\/span>/);
		expect(html.match(/class="dromos-alcove-art is-capsa"/g)).toHaveLength(1);
	});

	it('lays the books being read on the desk, each one button that opens its card', () => {
		const html = room();

		expect(html).toMatch(/<h3[^>]*>Leyendo ahora<\/h3>/);
		expect(buttonNames(html).filter((name) => name.startsWith('Abrir la ficha'))).toEqual(['Abrir la ficha de Mero cristianismo']);
		expect(html).toContain('Leyendo desde hace 12 días');
		expect(html).not.toContain('Confesiones');
	});

	it('leaves the desk bare with its line when nothing is being read', () => {
		const html = room([book('A', { shelf: 'Teología' })]);

		expect(html).toContain('No estás leyendo ningún libro. Elige uno de un estante.');
		expect(buttonNames(html).filter((name) => name.startsWith('Abrir la ficha'))).toEqual([]);
	});

	it('says the library is empty, with no summary and no alcove to open', () => {
		for (const books of [[], [book('Viejo', { status: 'archived' })]]) {
			const html = room(books);
			expect(html).toContain('La biblioteca está vacía. Pídele a Esdras que agregue los libros que quieres leer.');
			expect(html).not.toContain('dromos-library-summary');
			expect(html).not.toContain('<button');
		}
		expect(room([], en)).toContain('The library is empty. Ask Esdras to add the books you want to read.');
	});

	it('builds the wall and the desk in layers, background, drawing and panels, the first two hidden from screen readers (M7 S6)', () => {
		const html = room();

		for (const scene of ['wall', 'desk']) expect(layersOf(html, scene)).toEqual(['background', 'drawing', 'panels']);
		expect(html).toMatch(/data-layer="background" aria-hidden="true"/);
		expect(html).toMatch(/data-layer="drawing" aria-hidden="true"/);
	});

	it('takes every color of its drawings from a token, so the night can repaint them', () => {
		expect(room()).not.toMatch(/(fill|stroke|stop-color)="#/);
		expect(room()).toContain('dromos-library-lamp');
	});
});

describe('AlcoveButton and DeskScroll', () => {
	it('open their shelf and their card', () => {
		const opened: string[] = [];
		const view = libraryRoomView(LIBRARY, TODAY, es);
		const [alcove] = view.alcoves;
		const [scroll] = view.desk.scrolls;
		if (!alcove || !scroll) throw new Error('missing view');

		clickOf(AlcoveButton({ view: alcove, onOpen: (id) => opened.push(`shelf:${id}`) }))();
		clickOf(DeskScroll({ view: scroll, onOpen: (path) => opened.push(`card:${path}`) }))();

		expect(opened).toEqual(['shelf:programación', 'card:Bibliotheke/Mero cristianismo.md']);
	});
});

describe('LibraryShelf: one shelf (M7 S5)', () => {
	it('shows its books in rows, reading first with paused ones labeled, and hides an empty row', () => {
		const html = shelf('Teología');

		expect([...html.matchAll(/<h3[^>]*>(.*?)<\/h3>/g)].map((match) => match[1])).toEqual(['Leyendo · 2', 'Pendientes · 1', 'Terminados · 1']);
		expect([...shelf('Programación').matchAll(/<h3[^>]*>(.*?)<\/h3>/g)].map((match) => match[1])).toEqual(['Terminados · 1']);
	});

	it('makes each scroll one button named after its book, with a hanging tag and its state in words', () => {
		const html = shelf('Teología');

		expect(buttonNames(html)).toEqual(['Abrir la ficha de Mero cristianismo', 'Abrir la ficha de Confesiones', 'Abrir la ficha de El costo del discipulado', 'Abrir la ficha de El conocimiento del Dios santo']);
		expect(html).toMatch(/<span class="dromos-sillybos"><span class="dromos-sillybos-title">Mero cristianismo<\/span><span class="dromos-sillybos-author">C. S. Lewis<\/span><\/span>/);
		expect(html).toMatch(/<span class="dromos-shelf-scroll-state">Leyendo<\/span><span class="dromos-shelf-scroll-note">En la mesa de lectura<\/span>/);
		expect(html).toContain('<span class="dromos-shelf-scroll-state">En pausa</span>');
		expect(shelf('Programación')).toContain('<span class="dromos-shelf-scroll-state">Falta la reflexión</span>');
	});

	it('draws each state as its own scroll, the text always beside it', () => {
		const html = shelf('Teología');

		for (const state of ['reading', 'paused', 'pending', 'sealed']) expect(html).toContain(`dromos-scroll-art is-${state}`);
		expect(shelf('Programación')).toContain('dromos-scroll-art is-reflection-missing');
	});

	it('builds the shelf in layers too (M7 S6)', () => {
		expect(layersOf(shelf('Teología'), 'shelf')).toEqual(['background', 'drawing', 'panels']);
	});

	it('opens a card from a scroll', () => {
		const opened: string[] = [];
		const scroll = libraryShelfView(LIBRARY, shelfId('Teología'), TODAY, es)?.rows[0]?.scrolls[0];
		if (!scroll) throw new Error('missing scroll');

		clickOf(ShelfScrollButton({ view: scroll, onOpen: (path) => opened.push(path) }))();

		expect(opened).toEqual(['Bibliotheke/Mero cristianismo.md']);
	});
});

describe('BookCard: the card in the modal (M7 S5)', () => {
	const mere = (overrides: Partial<Book> = {}) => book('Mero cristianismo', { author: 'C. S. Lewis', shelf: 'Teología', status: 'active', started: '2026-10-28', reflection: aReflection(['about', 'kept']), ...overrides });

	it('unrolls the scroll between its rods: title, byline, state, dates and the four sections with whether each is written', () => {
		const html = card(mere());

		expect(html).toMatch(/<h2 class="dromos-book-card-title">Mero cristianismo<\/h2>/);
		expect(html).toContain('C. S. Lewis · Teología');
		expect(html).toContain('Empezado el 28 de octubre · Leyendo desde hace 12 días');
		expect(html.match(/class="dromos-umbilicus/g)).toHaveLength(2);
		expect([...html.matchAll(/<h3 class="dromos-book-section-heading">(.*?)<\/h3><p class="dromos-book-section-status[^"]*">(.*?)<\/p>/g)].map((match) => [match[1], match[2]])).toEqual([
			['De qué trata', 'Escrita'],
			['Qué me quedó', 'Escrita'],
			['Qué cambia en mí', 'Sin escribir todavía'],
			['Con qué lo conecto', 'Sin escribir todavía'],
		]);
	});

	it('offers "Empezar a leer" on a pending book, its muted line describing the button', () => {
		const html = card(mere({ status: 'planning', started: null }));

		expect(buttonTexts(html)).toEqual(['Empezar a leer', 'Abrir la nota']);
		expect(html).toMatch(/<button type="button" class="dromos-btn is-primary" aria-describedby="([^"]+)">Empezar a leer<\/button><p class="dromos-book-card-hint" id="\1">Crea la tarea de lectura en tus quests<\/p>/);
	});

	it('offers "Terminar" on a book being read', () => {
		expect(buttonTexts(card(mere()))).toEqual(['Terminar', 'Abrir la nota']);
	});

	it('shows no state button when the actions are not wired', () => {
		expect(buttonTexts(card(mere(), { start: false, finish: false }))).toEqual(['Abrir la nota']);
		expect(buttonTexts(card(mere({ status: 'planning' }), { start: false, finish: false }))).toEqual(['Abrir la nota']);
	});

	it('offers only the note on a sealed book, and draws the clay seal with its words', () => {
		const html = card(mere({ status: 'completed', reflection: FULL }));

		expect(buttonTexts(html)).toEqual(['Abrir la nota']);
		expect(html).toMatch(/<span class="dromos-seal dromos-book-seal is-sealed" aria-hidden="true">/);
		expect(html).toContain('<p class="dromos-book-seal-text">Sellado con su reflexión</p>');
	});

	it('leaves the seal an empty outline: "Falta la reflexión" on a finished book, which makes the note the primary button', () => {
		const html = card(mere({ status: 'completed' }));

		expect(html).toMatch(/<span class="dromos-book-seal is-empty" aria-hidden="true"><\/span><p class="dromos-book-seal-text">Falta la reflexión<\/p>/);
		expect(html).toMatch(/<button type="button" class="dromos-btn is-primary">Abrir la nota<\/button>/);
	});

	it('says when an unfinished book is sealed', () => {
		expect(card(mere())).toContain('<p class="dromos-book-seal-text">Se sella al terminar, con las cuatro partes escritas</p>');
	});

	it('keeps a busy button focusable, says what it is doing, and lets no other state action start', () => {
		const html = card(mere({ status: 'planning' }), { start: true, finish: true }, 'start');

		expect(html).toMatch(/<button type="button" class="dromos-btn is-primary" aria-describedby="[^"]+" aria-disabled="true">Empezando…<\/button>/);
		expect(html).not.toMatch(/<button[^>]*disabled=""/);
	});

	it('adds no close button of its own: Obsidian\'s modal has one, and Escape', () => {
		expect(card(mere())).not.toContain('×');
		expect(buttonTexts(card(mere())).length).toBe(2);
	});

	it('builds the card in layers (M7 S6)', () => {
		expect(layersOf(card(mere()), 'card')).toEqual(['background', 'drawing', 'panels']);
	});

	it('speaks English', () => {
		const html = card(mere({ status: 'planning', started: null }), { start: true, finish: true }, null, en);
		expect(buttonTexts(html)).toEqual(['Start reading', 'Open the note']);
		expect(html).toContain('Creates the reading to-do in your quests');
	});
});

describe('BookCard: the text of the reflection, read-only (M7 S5, S2)', () => {
	const PATH = 'Bibliotheke/Mero cristianismo.md';
	const TEXT: ReflectionText = { about: 'Un caso para *creer*.', kept: '### Cita\n\n> [[Aslan]]', changes: 'No contada.', connects: '' };
	const mere = (overrides: Partial<Book> = {}) => book('Mero cristianismo', { shelf: 'Teología', status: 'active', started: '2026-10-28', reflection: aReflection(['about', 'kept']), ...overrides });
	const render: MarkdownRender = () => noop;

	it('renders one MarkdownBlock per written part, with the book\'s path so its links resolve', () => {
		const tree = BookCard({ view: bookCardView(mere(), TODAY, es, { start: true, finish: true }, TEXT), busy: null, onStart: noop, onFinish: noop, onOpenNote: noop, renderMarkdown: render });
		const blocks = componentsOf(tree, MarkdownBlock).map((element) => element.props);

		expect(blocks.map((props) => [props.markdown, props.sourcePath])).toEqual([
			['Un caso para *creer*.', PATH],
			['### Cita\n\n> [[Aslan]]', PATH],
		]);
		for (const props of blocks) {
			expect(props.render).toBe(render);
			expect(props.className).toBe('dromos-book-section-text');
		}
	});

	it('draws the text box of a written part in place of its label, and keeps the label of an unwritten one', () => {
		const html = card(mere(), { start: true, finish: true }, null, es, TEXT);

		expect(html).toContain('<h3 class="dromos-book-section-heading">De qué trata</h3><div class="dromos-book-section-text markdown-rendered"></div>');
		expect(html).toContain('<h3 class="dromos-book-section-heading">Qué cambia en mí</h3><p class="dromos-book-section-status">Sin escribir todavía</p>');
		expect(html).not.toContain('Escrita');
		expect(html).toContain('<ul class="dromos-book-sections has-text"');
	});

	it('draws no MarkdownBlock while the text loads: the written parts say "Escrita"', () => {
		const tree = BookCard({ view: bookCardView(mere(), TODAY, es, { start: true, finish: true }), busy: null, onStart: noop, onFinish: noop, onOpenNote: noop, renderMarkdown: render });

		expect(componentsOf(tree, MarkdownBlock)).toEqual([]);
		expect(card(mere())).toContain('<ul class="dromos-book-sections"');
	});
	it('closes the card when a link in the text is followed, so the note it opens is in view', () => {
		let closed = 0;
		const tree = BookCard({ view: bookCardView(mere(), TODAY, es, { start: true, finish: true }, TEXT), busy: null, onStart: noop, onFinish: noop, onOpenNote: noop, renderMarkdown: render, onFollowLink: () => (closed += 1) });
		const list = elementsOf(tree).find((element) => element.type === 'ul');
		const click = list?.props.onClick as ((event: { target: unknown }) => void) | undefined;
		const target = (link: boolean) => ({ closest: (selector: string) => (link && selector === 'a.internal-link' ? {} : null) });

		expect(click).toBeTypeOf('function');
		click?.({ target: target(false) });
		expect(closed).toBe(0);
		click?.({ target: target(true) });
		expect(closed).toBe(1);
	});
});

describe('LibraryRoom: the habits beside the desk (ADR-017, S2)', () => {
	const BIBLIOTHEKE = '03 - Areas/Bibliotheke/Archeion - Bibliotheke.md';
	const synced: CampaignSnapshot = {
		campaigns: [],
		areas: [area({ path: BIBLIOTHEKE, habits: [habit('Leer 10 minutos', { habiticaId: 'd1', streak: 6 }), habit('Releer notas', { days: 14 })] })],
		issues: [],
		lastSyncedAt: new Date('2026-11-09T12:00:00Z'),
		status: { kind: 'synced' },
	};
	const habits = (t = es, snapshot = synced) => libraryHabitsView(snapshot, t);
	const roomWithHabits = (t = es, sendingHabit: { areaPath: string; title: string } | null = null) =>
		renderToStaticMarkup(
			<I18nProvider t={t}>
				<LibraryRoom view={libraryRoomView(LIBRARY, TODAY, t)} habits={habits(t)} sendingHabit={sendingHabit} onSendHabit={noop} onOpenShelf={noop} onOpenCard={noop} />
			</I18nProvider>,
		);
	/** The `<h3>` titles of the room, in document order. */
	const headings = (html: string): string[] => [...html.matchAll(/<h3[^>]*>(.*?)<\/h3>/g)].map((match) => match[1] ?? '');

	it('draws the habits right after the desk, under their own heading, each with its streak', () => {
		const html = roomWithHabits();

		expect(headings(html)).toEqual(['Los estantes', 'Leyendo ahora', 'Diarias']);
		expect(html.indexOf('dromos-library-habits')).toBeGreaterThan(html.indexOf('dromos-library-desk'));
		expect(html).toMatch(/<section class="dromos-section dromos-library-habits" aria-labelledby="dromos-library-habits"><h3 class="dromos-card-title" id="dromos-library-habits">Diarias<\/h3>/);
		expect(html).toContain('Racha: 6 de 21 días');
		expect(html).toContain('Meta: 14 días');
		expect(html.match(/<li class="dromos-habit is-/g)).toHaveLength(2);
	});

	it('offers "Enviar a tus quests" only on the habit never sent, and says "Enviando…" while it goes', () => {
		expect(buttonTexts(roomWithHabits())).toContain('Enviar a tus quests');
		expect(buttonTexts(roomWithHabits()).filter((text) => text === 'Enviar a tus quests')).toHaveLength(1);
		expect(roomWithHabits(es, { areaPath: BIBLIOTHEKE, title: 'Releer notas' })).toContain('Enviando…');
		expect(roomWithHabits(en)).toContain('>Dailies</h3>');
	});

	it('sends the habit with the path of its area', () => {
		const sent: string[] = [];
		const tree = LibraryRoom({
			view: libraryRoomView(LIBRARY, TODAY, es),
			habits: habits(),
			sendingHabit: { areaPath: BIBLIOTHEKE, title: 'Releer notas' },
			onSendHabit: (areaPath, title) => sent.push(`${areaPath}|${title}`),
			onOpenShelf: noop,
			onOpenCard: noop,
		});
		const rows = componentsOf(tree, HabitRow);

		expect(rows.map((row) => row.props.sending)).toEqual([false, true]);
		(rows[1]?.props.onSend as () => void)();
		expect(sent).toEqual([`${BIBLIOTHEKE}|Releer notas`]);
	});

	it('draws no habits block when the reading areas have no habits', () => {
		const html = renderToStaticMarkup(<LibraryRoom view={libraryRoomView(LIBRARY, TODAY, es)} habits={habits(es, { ...synced, areas: [] })} onOpenShelf={noop} onOpenCard={noop} />);

		expect(html).not.toContain('dromos-library-habits');
		expect(headings(html)).toEqual(['Los estantes', 'Leyendo ahora']);
		expect(room()).not.toContain('dromos-library-habits');
	});
});

describe('LibraryRoom: a reading daily deleted in Habitica (ADR-021)', () => {
	const BIBLIOTHEKE = '03 - Areas/Bibliotheke/Archeion - Bibliotheke.md';
	const deleted: CampaignSnapshot = {
		campaigns: [],
		areas: [area({ path: BIBLIOTHEKE, habits: [habit('Leer 10 minutos', { habiticaId: 'd1', repeat: ['mon', 'wed', 'fri'], checklist: ['Elegir libro'] }), habit('Releer notas')] })],
		issues: [{ campaignPath: BIBLIOTHEKE, taskTitle: 'Leer 10 minutos', kind: 'habitica-task-deleted' }],
		lastSyncedAt: new Date('2026-11-09T12:00:00Z'),
		status: { kind: 'synced' },
	};

	it('shows its days, its items, "Borrada en tu servidor" and "Enviar de nuevo"', () => {
		const html = renderToStaticMarkup(
			<I18nProvider t={es}>
				<LibraryRoom view={libraryRoomView(LIBRARY, TODAY, es)} habits={libraryHabitsView(deleted, es)} onOpenShelf={noop} onOpenCard={noop} />
			</I18nProvider>,
		);

		expect(html).toContain('<span class="dromos-habit-meta"><span>lun · mié · vie</span><span>1 ítem</span></span>');
		expect(html).toContain('Borrada en tu servidor');
		expect(html).toContain('Enviar de nuevo');
	});

	it('sends the deleted daily again, and the unsent one for the first time, each with the path of its area', () => {
		const calls: string[] = [];
		const tree = LibraryRoom({
			view: libraryRoomView(LIBRARY, TODAY, es),
			habits: libraryHabitsView(deleted, es),
			onSendHabit: (areaPath, title) => calls.push(`send:${areaPath}|${title}`),
			onResendHabit: (areaPath, title) => calls.push(`resend:${areaPath}|${title}`),
			onOpenShelf: noop,
			onOpenCard: noop,
		});

		for (const row of componentsOf(tree, HabitRow)) (row.props.onSend as () => void)();

		expect(calls).toEqual([`resend:${BIBLIOTHEKE}|Leer 10 minutos`, `send:${BIBLIOTHEKE}|Releer notas`]);
	});
});

describe('LibraryRoom: paintings from the vault (own-art S3)', () => {
	const art = sceneArtView({ ...NO_SCENE_ART, wall: { light: null, dark: 'app://v/wall-dark.webp', lightVideo: null, darkVideo: null }, desk: { light: 'app://v/desk-light.webp', dark: 'app://v/desk-dark.webp', lightVideo: null, darkVideo: null } });
	const painted = renderToStaticMarkup(<LibraryRoom view={libraryRoomView(LIBRARY, TODAY, es)} onOpenShelf={noop} onOpenCard={noop} art={art} />);

	it('marks the wall and the desk with their themes and passes the paintings to the stylesheet', () => {
		expect(painted).toContain('class="dromos-library-scene is-wall dromos-panel has-art-dark" data-scene="wall" style="--dromos-art-dark:url(&quot;app://v/wall-dark.webp&quot;)"');
		expect(painted).toContain(
			'class="dromos-library-scene is-desk dromos-panel has-art-light has-art-dark" data-scene="desk" style="--dromos-art-light:url(&quot;app://v/desk-light.webp&quot;);--dromos-art-dark:url(&quot;app://v/desk-dark.webp&quot;)"',
		);
	});

	it('keeps the three layers, the drawing included, for the stylesheet to choose by theme', () => {
		expect(layersOf(painted, 'wall')).toEqual(['background', 'drawing', 'panels']);
		expect(layersOf(painted, 'desk')).toEqual(['background', 'drawing', 'panels']);
	});

	it('leaves a scene without paintings as it was', () => {
		const html = room();
		expect(html).not.toContain('has-art');
		expect(html).not.toContain('--dromos-art');
		expect(renderToStaticMarkup(<LibraryRoom view={libraryRoomView(LIBRARY, TODAY, es)} onOpenShelf={noop} onOpenCard={noop} art={sceneArtView(NO_SCENE_ART)} />)).toBe(html);
	});
});

describe('The scroll on the desk and the book card (own-art L13)', () => {
	const view = libraryRoomView(LIBRARY, TODAY, es);
	const [scroll] = view.desk.scrolls;
	if (!scroll) throw new Error('missing scroll');

	it('draws no scroll inside a desk scroll: the papyrus is the scroll', () => {
		const html = renderToStaticMarkup(<DeskScroll view={scroll} onOpen={noop} />);
		expect(html).not.toContain('dromos-scroll-art');
		expect(html).toContain('Mero cristianismo');
	});

	it('lays the book card on the desk painting and keeps its rods', () => {
		const desk = sceneArtView({ ...NO_SCENE_ART, desk: { light: 'app://v/desk-light.webp', dark: 'app://v/desk-dark.webp', lightVideo: null, darkVideo: null } }).desk;
		const html = renderToStaticMarkup(
			<BookCard view={bookCardView(aBook({ path: 'B/x.md', title: 'X' }), TODAY, es, { start: true, finish: true }, null)} busy={null} onStart={noop} onFinish={noop} onOpenNote={noop} renderMarkdown={renderNothing} painting={desk} />,
		);
		expect(html).toContain('class="dromos-library-scene is-card has-art-light has-art-dark" data-scene="card" style="--dromos-art-light:url(&quot;app://v/desk-light.webp&quot;);--dromos-art-dark:url(&quot;app://v/desk-dark.webp&quot;)"');
		expect(html).toContain('dromos-umbilicus is-left');
		expect(html).toContain('dromos-umbilicus is-right');
	});

	it('leaves the book card as it was without a desk painting', () => {
		const entry = aBook({ path: 'B/x.md', title: 'X' });
		const plain = renderToStaticMarkup(<BookCard view={bookCardView(entry, TODAY, es, { start: true, finish: true }, null)} busy={null} onStart={noop} onFinish={noop} onOpenNote={noop} renderMarkdown={renderNothing} />);
		expect(plain).not.toContain('has-art');
		expect(renderToStaticMarkup(<BookCard view={bookCardView(entry, TODAY, es, { start: true, finish: true }, null)} busy={null} onStart={noop} onFinish={noop} onOpenNote={noop} renderMarkdown={renderNothing} painting={null} />)).toBe(plain);
	});
});

describe('LibraryShelf: a painting from the vault (own-art L16)', () => {
	const view = libraryShelfView(LIBRARY, shelfId('Teología'), TODAY, es);
	if (!view) throw new Error('no shelf');

	it('marks the shelf with its themes and passes the paintings to the stylesheet', () => {
		const art = sceneArtView({ ...NO_SCENE_ART, shelf: { light: 'app://v/shelf-light.webp', dark: 'app://v/shelf-dark.webp', lightVideo: null, darkVideo: null } });
		const html = renderToStaticMarkup(<LibraryShelf view={view} onOpenCard={noop} art={art} />);
		expect(html).toContain('class="dromos-library-scene is-shelf dromos-library-shelf has-art-light has-art-dark" data-scene="shelf" style="--dromos-art-light:url(&quot;app://v/shelf-light.webp&quot;);--dromos-art-dark:url(&quot;app://v/shelf-dark.webp&quot;)"');
		expect(layersOf(html, 'shelf')).toEqual(['background', 'drawing', 'panels']);
	});

	it('leaves the shelf as it was without one', () => {
		const plain = shelf('Teología');
		expect(plain).not.toContain('has-art');
		expect(renderToStaticMarkup(<LibraryShelf view={view} onOpenCard={noop} art={sceneArtView(NO_SCENE_ART)} />)).toBe(plain);
	});
});
