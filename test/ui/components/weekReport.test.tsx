import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { weekReport, type KairosDay, type SpendingNote } from '../../../src/domain';
import { createTranslator } from '../../../src/i18n';
import { HomeScreen } from '../../../src/ui/containers/HomeScreen';
import { WeekReportCard } from '../../../src/ui/organisms/WeekReportCard';
import { weekReportView, type WeekReportView } from '../../../src/ui/presenters/weekReportView';
import { dailyNote, kairosDay as day } from '../../fakes/appNotes';
import { homeDeps, noop } from './homeDeps';

const TODAY = '2026-11-17';
const es = createTranslator('es');

const FULL = [
	day('2026-11-08', 64),
	day('2026-11-09', 38),
	day('2026-11-10', 52),
	day('2026-11-11', 71, ['Instagram']),
	day('2026-11-12', 45),
	day('2026-11-13', 29),
	day('2026-11-14', 96, ['Instagram', 'YouTube']),
];
const PARTIAL = [day('2026-11-09', 0), day('2026-11-10', 0), day('2026-11-11', 0), day('2026-11-12', 0), day('2026-11-13', 3)];
const MONEY = [dailyNote('2026-11-08', 280000, 0, { categories: [{ id: 'cat_other', name: 'Otros', spent: 280000 }] }), dailyNote('2026-11-09', 132300, 0, { categories: [{ id: 'cat_food', name: 'Comida', spent: 132300 }] })];

function cardView(kairos: readonly KairosDay[], cheshbon: readonly SpendingNote[]): WeekReportView {
	const view = weekReportView(weekReport({ kairos, cheshbon }, TODAY), TODAY, es);
	if (view === null) throw new Error('expected a card');
	return view;
}

function render(view: WeekReportView, open: boolean): string {
	return renderToStaticMarkup(<WeekReportCard view={view} open={open} bodyId="home-week" onToggle={noop} renderIcon={noop} />);
}

// app-reports S7, option C: folded like a campaign, open in place.
describe('WeekReportCard folded (S7)', () => {
	const html = render(cardView(PARTIAL, []), false);

	it('is the section "Tu semana" whose header row is the toggle, folded', () => {
		expect(html).toMatch(/^<section class="dromos-section dromos-report" aria-labelledby="home-week-title"><h2 class="dromos-card-title" id="home-week-title">Tu semana<\/h2>/);
		expect(html).toMatch(/<button type="button" class="dromos-campaign-card-toggle" aria-expanded="false" aria-controls="home-week">.*La semana pasada, del 8 al 14 de noviembre/);
		expect(html).toMatch(/<div class="dromos-report-body" id="home-week" hidden="">/);
	});

	it('shows the week in words, seven tiny bars and the late line', () => {
		const summary = html.slice(html.indexOf('dromos-report-fold'), html.indexOf('dromos-report-body'));

		expect(summary).toContain('3 min en apps vigiladas');
		expect(summary.match(/<span class="dromos-report-mini-bar[^"]*"/g)).toHaveLength(7);
		expect(summary.match(/dromos-report-mini-bar is-missing/g)).toHaveLength(2);
		expect(summary).toContain('Kairos no escribe desde el 13 de noviembre.');
	});

	it('has no button but the toggle: the card only reads', () => {
		expect(html.match(/<button/g)).toHaveLength(1);
		expect(render(cardView(FULL, MONEY), true).match(/<button/g)).toHaveLength(1);
	});
});

describe('WeekReportCard open (S7, the detail of A)', () => {
	const html = render(cardView(FULL, MONEY), true);

	it('drops the folded row and shows the body', () => {
		expect(html).toContain('aria-expanded="true"');
		expect(html).not.toContain('dromos-report-fold');
		expect(html).toMatch(/<div class="dromos-report-body" id="home-week">/);
	});

	it('shows the phone: its total, average, seven bars and the days over the free limit', () => {
		expect(html).toContain('Teléfono');
		expect(html).toContain('<span class="dromos-report-figure">6 h 35 min</span> en apps vigiladas');
		expect(html).toContain('56 min al día de media · 7 días con nota');
		expect(html.match(/<li class="dromos-day[^"]*"/g)).toHaveLength(7);
		expect(html.match(/<li class="dromos-day is-over"/g)).toHaveLength(2);
		expect(html).toContain('2 de 7 días sobre el límite libre: Instagram y YouTube.');
	});

	it('shows the money: Gastos, Ingresos and Neto', () => {
		expect(html).toContain('Dinero');
		expect(html).toMatch(/<dt>Gastos<\/dt><dd>\$ 412\.300<\/dd>/);
		expect(html).toMatch(/<dt>Ingresos<\/dt><dd>\$ 0<\/dd>/);
		expect(html).toMatch(/<dt>Neto<\/dt><dd>−\$ 412\.300<\/dd>/);
		expect(html).toContain('2 de 7 días con nota');
	});

	// weekly-letter S2.
	it('shows the total screen time, the unlocks, the notifications and the focus as a list', () => {
		for (const [label, value] of [['Pantalla total', '23 h 20 min'], ['Desbloqueos', '350'], ['Notificaciones', '560'], ['Foco', '0 min']]) expect(html).toMatch(new RegExp(`<dt>${label}</dt><dd>${value}</dd>`));
	});

	it('shows each category with its amount, its share in words and a bar that is only drawn', () => {
		expect(html).toContain('Por categoría');
		expect(html.match(/<li class="dromos-report-category"/g)).toHaveLength(2);
		expect(html).toMatch(/Otros<\/span>.*\$ 280\.000.*68%.*<span class="dromos-report-category-track" aria-hidden="true"><span class="dromos-report-category-bar" style="width:67\.91%">/);
	});

	it('says what a figure lacks: its own days, or no data', () => {
		const old = render(cardView([day('2026-11-08', 5, [], { totalScreenMinutes: null, focusMinutes: null }), day('2026-11-09', 5, [], { focusMinutes: null })], [dailyNote('2026-11-08', 5, 0, { categories: null })]), true);

		expect(old).toMatch(/<dt>Pantalla total<\/dt><dd>3 h 20 min <span class="dromos-report-days-note">\(1 de 7 días\)<\/span><\/dd>/);
		expect(old).toMatch(/<dt>Foco<\/dt><dd class="is-missing">sin datos<\/dd>/);
		expect(old).toContain('Sin datos de categorías.');
	});

	it('hatches a day without a note and says the quiet lines of an app that never wrote', () => {
		const real = render(cardView(PARTIAL, []), true);

		expect(real.match(/<li class="dromos-day is-missing"/g)).toHaveLength(2);
		expect(real).toContain('Ningún día pasó el límite libre.');
		expect(real).toContain('Cheshbon todavía no ha dejado notas en Logos.');
		expect(real).not.toContain('dromos-report-ledger');
	});

	it('never shows a link to the notes nor the keys it leaves out', () => {
		for (const text of ['Abrir la nota', '<a ', 'first_app', 'unlocks', 'notifications', 'focus_minutes', 'gold']) expect(html).not.toContain(text);
	});
});

// Existing behavior: home with no app notes is drawn exactly as before (the differential check compares the markup).
describe('HomeScreen without app notes', () => {
	it('draws no week card', () => {
		for (const language of ['en', 'es'] as const) expect(renderToStaticMarkup(<HomeScreen deps={homeDeps({ language })} />)).not.toContain('dromos-report');
	});
});
