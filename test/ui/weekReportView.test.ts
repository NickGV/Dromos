import { describe, expect, it } from 'vitest';
import { weekReport, type KairosDay, type SpendingNote } from '../../src/domain';
import { createTranslator } from '../../src/i18n';
import { weekReportView, type WeekReportView } from '../../src/ui/presenters/weekReportView';
import { dailyNote, kairosDay as day, weeklyNote } from '../fakes/appNotes';

/** A Tuesday: the last complete week is Sunday 8 to Saturday 14. */
const TODAY = '2026-11-17';
const es = createTranslator('es');
const en = createTranslator('en');

const OTHER = { id: 'cat_other', name: 'Otros', spent: 280000 };
const FOOD = { id: 'cat_food', name: 'Comida', spent: 132300 };

// A full week of both apps, and a partial one: Kairos stopped on Friday and Cheshbon never wrote.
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
const MONEY = [
	dailyNote('2026-11-08', 280000, 0, { categories: [OTHER] }),
	dailyNote('2026-11-09', 132300, 0, { categories: [FOOD] }),
	...['2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13', '2026-11-14'].map((date) => dailyNote(date, 0)),
];

function view(kairos: readonly KairosDay[], cheshbon: readonly SpendingNote[], t = es, today = TODAY): WeekReportView | null {
	return weekReportView(weekReport({ kairos, cheshbon }, today), today, t);
}

function shown(kairos: readonly KairosDay[], cheshbon: readonly SpendingNote[], t = es, today = TODAY): WeekReportView {
	const result = view(kairos, cheshbon, t, today);
	if (result === null) throw new Error('expected a card');
	return result;
}

function phoneOf(card: WeekReportView): Extract<WeekReportView['phone'], { kind: 'data' }> {
	if (card.phone.kind !== 'data') throw new Error('expected phone data');
	return card.phone;
}

function moneyOf(card: WeekReportView): Extract<WeekReportView['money'], { kind: 'data' }> {
	if (card.money.kind !== 'data') throw new Error('expected money data');
	return card.money;
}

describe('weekReportView: a full week (weekly-letter S1, S2)', () => {
	const card = shown(FULL, MONEY);

	it('names the card and the week, Sunday to Saturday', () => {
		expect(card.title).toBe('Tu semana');
		expect(card.period).toBe('La semana pasada, del 8 al 14 de noviembre');
	});

	it('gives the phone: the minutes in watched apps, the daily average and the days over the free limit', () => {
		expect(card.phone).toMatchObject({
			kind: 'data',
			title: 'Teléfono',
			source: 'Kairos',
			total: '6 h 35 min',
			totalLabel: 'en apps vigiladas',
			average: '56 min al día de media · 7 días con nota',
			over: '2 de 7 días sobre el límite libre: Instagram y YouTube.',
			anyOver: true,
		});
	});

	it('draws seven bars Sunday to Saturday with each day minutes, the days over the limit marked', () => {
		const { days } = phoneOf(card);

		expect(days.map((entry) => entry.label)).toEqual(['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']);
		expect(days.map((entry) => entry.date)).toEqual(['8', '9', '10', '11', '12', '13', '14']);
		expect(days.map((entry) => entry.value)).toEqual(['64', '38', '52', '71', '45', '29', '96']);
		expect(days.map((entry) => entry.over)).toEqual([false, false, false, true, false, false, true]);
		expect(days.map((entry) => entry.missing)).toEqual([false, false, false, false, false, false, false]);
		expect(days[6]?.height).toBe(100);
		expect(days[1]?.height).toBe(39.58);
		expect(days[3]?.text).toBe('miércoles 11 nov: 1 h 11 min, Instagram sobre el límite libre');
		expect(days[0]?.text).toBe('domingo 8 nov: 1 h 4 min');
	});

	it('gives the total screen time, the unlocks, the notifications and the focus', () => {
		expect(phoneOf(card).figures).toEqual([
			{ key: 'screen', label: 'Pantalla total', value: '23 h 20 min', days: null, missing: false },
			{ key: 'unlocks', label: 'Desbloqueos', value: '350', days: null, missing: false },
			{ key: 'notifications', label: 'Notificaciones', value: '560', days: null, missing: false },
			{ key: 'focus', label: 'Foco', value: '0 min', days: null, missing: false },
		]);
	});

	it('groups the thousands of a count as the money does', () => {
		const busy = shown([day('2026-11-08', 1, [], { notifications: 1234 })], []);

		expect(phoneOf(busy).figures[2]?.value).toBe('1.234');
		expect(phoneOf(shown([day('2026-11-08', 1, [], { notifications: 1234 })], [], en)).figures[2]?.value).toBe('1,234');
	});

	it('gives the money of the daily notes, a negative net with a true minus sign', () => {
		expect(card.money).toMatchObject({
			kind: 'data',
			title: 'Dinero',
			source: 'Cheshbon',
			days: '7 días con nota',
			rows: [
				{ label: 'Gastos', value: '$ 412.300' },
				{ label: 'Ingresos', value: '$ 0' },
			],
			net: { label: 'Neto', value: '−$ 412.300' },
		});
	});

	it('gives the categories, the largest first, with their share', () => {
		expect(moneyOf(card).categories).toEqual({
			title: 'Por categoría',
			items: [
				{ key: 'cat_other', name: 'Otros', amount: '$ 280.000', share: '68%', width: 67.91 },
				{ key: 'cat_food', name: 'Comida', amount: '$ 132.300', share: '32%', width: 32.09 },
			],
			none: null,
		});
	});

	it('folds to the week in words', () => {
		expect(card.summary).toEqual(['6 h 35 min en apps vigiladas', 'gastos $ 412.300']);
	});
});

describe('weekReportView: money formatting', () => {
	it('groups thousands with a dot and writes a positive net as it is', () => {
		expect(shown(FULL, [dailyNote('2026-11-08', 538900, 2400000)]).money).toMatchObject({ rows: [{ value: '$ 538.900' }, { value: '$ 2.400.000' }], net: { value: '$ 1.861.100' } });
	});

	it('writes English money with a comma and no space', () => {
		expect(shown(FULL, MONEY, en).money).toMatchObject({ rows: [{ label: 'Spent', value: '$412,300' }, { label: 'Income', value: '$0' }], net: { label: 'Net', value: '−$412,300' } });
	});

	it('does not round a small category down to nothing', () => {
		const [, small] = moneyOf(shown(FULL, [dailyNote('2026-11-08', 100100, 0, { categories: [{ ...OTHER, spent: 100000 }, { ...FOOD, spent: 100 }] })])).categories?.items ?? [];

		expect(small).toMatchObject({ name: 'Comida', share: '<1%' });
	});
});

// S3: what is missing says so, and is never a zero.
describe('weekReportView: missing data', () => {
	const card = shown(PARTIAL, []);

	it('says over how many of the seven days the phone is', () => {
		expect(card.phone).toMatchObject({ total: '3 min', average: 'Menos de 1 min al día de media · 5 de 7 días con nota', over: 'Ningún día pasó el límite libre.', anyOver: false });
	});

	it('draws a day without a note as missing, with no value', () => {
		const { days } = phoneOf(card);

		expect(days.map((entry) => entry.value)).toEqual(['', '0', '0', '0', '0', '3', '']);
		expect(days.map((entry) => entry.missing)).toEqual([true, false, false, false, false, false, true]);
		expect(days[6]).toMatchObject({ height: 0, over: false, text: 'sábado 14 nov: sin datos' });
		// A small week is drawn against an hour, so 3 minutes is a low bar, not a full one.
		expect(days[5]?.height).toBe(5);
	});

	it('gives a figure no day has as no data, and one some days lack with its own days', () => {
		const old = { totalScreenMinutes: null, focusMinutes: null };
		const { figures } = phoneOf(shown([day('2026-11-08', 5, [], old), day('2026-11-09', 5, [], { focusMinutes: null })], []));

		expect(figures[0]).toEqual({ key: 'screen', label: 'Pantalla total', value: '3 h 20 min', days: '1 de 7 días', missing: false });
		expect(figures[1]).toMatchObject({ value: '100', days: null });
		expect(figures[3]).toEqual({ key: 'focus', label: 'Foco', value: 'sin datos', days: null, missing: true });
	});

	it('draws a day whose note has no minutes as missing, and the week with none as no data', () => {
		const odd = shown([day('2026-11-08', null), day('2026-11-09', 5)], []);
		const none = shown([day('2026-11-08', null, ['RVX'])], []);

		expect(phoneOf(odd).days[0]).toMatchObject({ missing: true, value: '', text: 'domingo 8 nov: sin datos' });
		expect(none.phone).toMatchObject({ total: 'Sin datos', average: '1 de 7 días con nota' });
		expect(none.summary).toEqual(['Sin datos de esta semana.']);
	});

	it('says nothing of the limits when no note says which apps went over', () => {
		expect(phoneOf(shown([{ ...day('2026-11-08', 5), exceeded: null }], [])).over).toBeNull();
	});

	it('says over how many days the money is, folded too', () => {
		const partial = shown(PARTIAL, [dailyNote('2026-11-08', 1000), dailyNote('2026-11-09', 0)]);

		expect(partial.money).toMatchObject({ days: '2 de 7 días con nota', rows: [{ value: '$ 1.000' }, { value: '$ 0' }] });
		expect(partial.summary).toEqual(['3 min en apps vigiladas', 'gastos $ 1.000 (2 de 7 días)']);
	});

	it('says when the categories are missing, and over how many days they are', () => {
		const old = dailyNote('2026-11-08', 1000, 0, { categories: null });

		expect(moneyOf(shown(FULL, [old])).categories).toEqual({ title: 'Por categoría', items: [], none: 'Sin datos de categorías.' });
		expect(moneyOf(shown(FULL, [old, dailyNote('2026-11-09', 5, 0, { categories: [{ ...FOOD, spent: 5 }] })])).categories).toMatchObject({ title: 'Por categoría (1 de 7 días)', none: null });
	});

	it('has no list of categories for a week in which nothing was spent', () => {
		expect(moneyOf(shown(FULL, [dailyNote('2026-11-08', 0)])).categories).toBeNull();
	});

	it('says when Kairos wrote nothing in the week but did before', () => {
		expect(shown([day('2026-11-02', 10)], MONEY).phone).toEqual({ kind: 'none', title: 'Teléfono', source: 'Kairos', text: 'Sin notas de Kairos esta semana.' });
	});
});

// S4: a Monday-to-Sunday note cannot be split.
describe('weekReportView: the money of a week without daily notes', () => {
	it('says Cheshbon wrote the week as a whole, with no figures', () => {
		const card = shown(FULL, [weeklyNote('2026-W46', '2026-11-09', '2026-11-15', 412300)]);

		expect(card.money).toEqual({ kind: 'none', title: 'Dinero', source: 'Cheshbon', text: 'Cheshbon anotó esta semana de lunes a domingo; no hay gasto por día.' });
		expect(card.summary).toEqual(['6 h 35 min en apps vigiladas']);
		expect(shown(FULL, [weeklyNote('2026-W46', '2026-11-09', '2026-11-15')], en).money).toMatchObject({ text: 'Cheshbon wrote this week from Monday to Sunday; there is no spending by day.' });
	});

	it('says there are no daily notes when Cheshbon wrote other days only', () => {
		expect(shown(FULL, [dailyNote('2026-11-16', 1)]).money).toEqual({ kind: 'none', title: 'Dinero', source: 'Cheshbon', text: 'Sin notas diarias de Cheshbon esta semana.' });
	});
});

// S5: a late app says so with its newest note, folded or open.
describe('weekReportView: late notes', () => {
	it('says Kairos has not written since its newest day', () => {
		expect(shown(PARTIAL, []).late).toEqual(['Kairos no escribe desde el 13 de noviembre.']);
		expect(shown(PARTIAL, [], en).late).toEqual(['Kairos has not written since November 13.']);
	});

	it('says Cheshbon has not written since its newest day, or the week of its newest weekly note', () => {
		const onTime = [...FULL, day('2026-11-16', 3)];

		expect(shown(onTime, [dailyNote('2026-11-13', 1)]).late).toEqual(['Cheshbon no escribe desde el 13 de noviembre.']);
		expect(shown(onTime, [dailyNote('2026-11-13', 1)], en).late).toEqual(['Cheshbon has not written since November 13.']);
		expect(shown(onTime, [weeklyNote('2026-W45', '2026-11-02', '2026-11-08')]).late).toEqual(['Cheshbon no escribe desde la semana del 2 de noviembre.']);
	});

	it('says nothing of an app that is on time', () => {
		expect(shown([...FULL, day('2026-11-16', 3)], [...MONEY, dailyNote('2026-11-16', 3)]).late).toEqual([]);
	});
});

describe('weekReportView: an app that never wrote', () => {
	it('draws no card when neither app has ever written a note of its type, nor before the first read', () => {
		expect(view([], [])).toBeNull();
		expect(weekReportView(null, TODAY, es)).toBeNull();
	});

	it('gives the half of the app that never wrote one quiet line', () => {
		expect(shown(PARTIAL, []).money).toEqual({ kind: 'none', title: 'Dinero', source: 'Cheshbon', text: 'Cheshbon todavía no ha dejado notas en Logos.' });
		expect(shown([], MONEY).phone).toEqual({ kind: 'none', title: 'Teléfono', source: 'Kairos', text: 'Kairos todavía no ha dejado notas en Logos.' });
	});

	it('drops the parts with no data from the folded line', () => {
		expect(shown(PARTIAL, []).summary).toEqual(['3 min en apps vigiladas']);
		expect(shown([], MONEY).summary).toEqual(['Gastos $ 412.300']);
		expect(shown([], MONEY, en).summary).toEqual(['Spent $412,300']);
		expect(shown([day('2026-11-02', 10)], [dailyNote('2026-11-02', 1)]).summary).toEqual(['Sin datos de esta semana.']);
	});
});

describe('weekReportView: the week in words', () => {
	it('names a week across two months, and the year only when it is not this one', () => {
		expect(shown(FULL, [], es, '2026-12-08').period).toBe('La semana pasada, del 29 de noviembre al 5 de diciembre');
		expect(shown(FULL, [], es, '2027-01-03').period).toBe('La semana pasada, del 27 de diciembre de 2026 al 2 de enero');
		expect(shown(FULL, [], en, '2026-12-08').period).toBe('Last week, November 29 to December 5');
	});

	it('writes hours on their own and long averages in hours', () => {
		expect(shown([day('2026-11-09', 120), day('2026-11-10', 10)], []).phone).toMatchObject({ total: '2 h 10 min', average: '1 h 5 min al día de media · 2 de 7 días con nota' });
		expect(shown([day('2026-11-09', 120)], []).phone).toMatchObject({ total: '2 h', average: '2 h al día de media · 1 de 7 días con nota' });
	});

	it('says the whole card in English, sentence case', () => {
		const card = shown(FULL, MONEY, en);

		expect(card.title).toBe('Your week');
		expect(card.period).toBe('Last week, November 8 to 14');
		expect(card.phone).toMatchObject({ title: 'Phone', totalLabel: 'in watched apps', average: '56 min a day on average · 7 days with a note', over: '2 of 7 days over the free limit: Instagram and YouTube.' });
		expect(phoneOf(card).figures.map((figure) => figure.label)).toEqual(['Total screen time', 'Unlocks', 'Notifications', 'Focus']);
		expect(card.money).toMatchObject({ title: 'Money', days: '7 days with a note', categories: { title: 'By category' } });
		expect(card.summary).toEqual(['6 h 35 min in watched apps', 'spent $412,300']);
		expect(shown(PARTIAL, [], en).money).toMatchObject({ text: 'Cheshbon has not left any notes in Logos yet.' });
		expect(shown(PARTIAL, [dailyNote('2026-11-02', 1)], en)).toMatchObject({ phone: { over: 'No day went over the free limit.', average: 'Under 1 min a day on average · 5 of 7 days with a note' }, money: { text: 'No daily Cheshbon notes this week.' } });
	});
});
