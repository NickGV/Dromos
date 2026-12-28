import type { CategoryWeek, CheshbonReport, KairosReport, PhoneDay, PhoneWeek, WeekFigure, WeekReport } from '../../domain';
import { plural, type Translator } from '../../i18n';
import { dayMonth, longDate, monthLong, weekdayLong, weekdayShort } from './dates';

/** One day of the phone strip, Sunday first. */
export interface PhoneDayView {
	readonly key: string;
	/** "lun". */
	readonly label: string;
	/** The day of the month, "9". */
	readonly date: string;
	/** Above the bar: "38", "0"; empty for a day without a note. */
	readonly value: string;
	/** In percent of the strip; 0 for a day without a note. */
	readonly height: number;
	/** Some watched app went over its free limit that day. */
	readonly over: boolean;
	/** No note for that day: no data, drawn hatched, never a zero. */
	readonly missing: boolean;
	/** Its words for screen readers: "miércoles 11 nov: 71 min, Instagram sobre el límite libre". */
	readonly text: string;
}

/** One figure under the strip: "Desbloqueos · 384". */
export interface FigureView {
	readonly key: 'screen' | 'unlocks' | 'notifications' | 'focus';
	readonly label: string;
	/** "28 h 2 min", "384"; "sin datos" when `missing`. */
	readonly value: string;
	/** "5 de 7 días" when fewer days have the figure than have a note; else `null`. */
	readonly days: string | null;
	/** No day of the week has it: no data, never a zero. */
	readonly missing: boolean;
}

/** What the week spent in one category. */
export interface CategoryView {
	readonly key: string;
	readonly name: string;
	readonly amount: string;
	/** "68%" of what the categories add up to. */
	readonly share: string;
	/** The bar, in percent of its track. */
	readonly width: number;
}

/** The categories of the week, or the line that says there are none to show. */
export interface CategoriesView {
	/** "Por categoría", with "(3 de 7 días)" when some daily notes have no categories. */
	readonly title: string;
	readonly items: readonly CategoryView[];
	/** "Sin datos de categorías." when no note has them; else `null`. */
	readonly none: string | null;
}

/** The phone half (from Kairos): the week's minutes, seven bars and four figures, or one quiet line. */
export type PhoneView =
	| {
			readonly kind: 'data';
			readonly title: string;
			readonly source: string;
			/** "6 h 35 min"; "Sin datos" when no note of the week has the minutes. */
			readonly total: string;
			/** "en apps vigiladas". */
			readonly totalLabel: string;
			/** "56 min al día de media · 5 de 7 días con nota". */
			readonly average: string;
			readonly days: readonly PhoneDayView[];
			/** "2 de 7 días sobre el límite libre: Instagram y YouTube." or "Ningún día pasó el límite libre."; `null` when no note says it. */
			readonly over: string | null;
			readonly anyOver: boolean;
			readonly figures: readonly FigureView[];
	  }
	| { readonly kind: 'none'; readonly title: string; readonly source: string; readonly text: string };

/** The money half (from Cheshbon): Gastos, Ingresos, Neto and the categories, or one quiet line. */
export type MoneyView =
	| {
			readonly kind: 'data';
			readonly title: string;
			readonly source: string;
			readonly rows: readonly { readonly label: string; readonly value: string }[];
			readonly net: { readonly label: string; readonly value: string };
			/** "5 de 7 días con nota". */
			readonly days: string;
			/** `null` when nothing was spent in any category. */
			readonly categories: CategoriesView | null;
	  }
	| { readonly kind: 'none'; readonly title: string; readonly source: string; readonly text: string };

/** The card "Tu semana" (app-reports S7, option C; weekly-letter S1-S5): folded to one row, open in place. */
export interface WeekReportView {
	readonly title: string;
	/** "La semana pasada, del 8 al 14 de noviembre". */
	readonly period: string;
	/** The folded line, its parts with data only: ["6 h 35 min en apps vigiladas", "gastos $ 412.300"]. */
	readonly summary: readonly string[];
	/** "Kairos no escribe desde el 13 de noviembre."; one per late app, shown folded or open. */
	readonly late: readonly string[];
	readonly phone: PhoneView;
	readonly money: MoneyView;
}

const KAIROS = 'Kairos';
const CHESHBON = 'Cheshbon';
/** A quiet week is drawn against an hour, so a few minutes stay a low bar. */
const MIN_SCALE_MINUTES = 60;
const MINUTES_PER_HOUR = 60;
const DAYS_PER_WEEK = 7;

/**
 * The card "Your week" (app-reports S7, weekly-letter S1-S5) from one read of the vault, or `null` when there is
 * nothing to draw: before the first read, or while neither Kairos nor Cheshbon has ever written a
 * note of its type and there is no letter for its foot (`hasLetter`, weekly-letter S7). An app that never wrote gets one quiet line in its half. It shows only what the
 * report holds: never merchants, accounts, `first_app` or written reasons.
 */
export function weekReportView(report: WeekReport | null, today: string, t: Translator, hasLetter = false): WeekReportView | null {
	if (report === null || (report.kairos === null && report.cheshbon === null && !hasLetter)) return null;
	const phone = phoneView(report.kairos, t);
	const money = moneyView(report.cheshbon, t);
	return {
		title: t('report.title'),
		period: periodText(report.week.start, report.week.end, today, t),
		summary: summaryOf(report, t),
		late: [
			...(report.kairos?.late ? [t('report.late.kairos', { date: longDate(report.kairos.newest, today, t) })] : []),
			...(report.cheshbon?.late ? [t(report.cheshbon.newest.weekly ? 'report.late.cheshbon' : 'report.late.cheshbonDay', { date: longDate(report.cheshbon.newest.date, today, t) })] : []),
		],
		phone,
		money,
	};
}

function phoneView(kairos: KairosReport | null, t: Translator): PhoneView {
	const title = t('report.phone.title');
	if (kairos === null) return { kind: 'none', title, source: KAIROS, text: t('report.phone.never') };
	const { phone } = kairos;
	if (phone.daysWithNote === 0) return { kind: 'none', title, source: KAIROS, text: t('report.phone.missing') };
	const { watched, over } = phone;
	const scale = Math.max(MIN_SCALE_MINUTES, ...phone.days.map((day) => day.note?.screenMinutes ?? 0));
	const days = notedDays(phone.daysWithNote, t);
	return {
		kind: 'data',
		title,
		source: KAIROS,
		total: watched === null ? t('report.figure.noneFirst') : duration(watched.sum, t),
		totalLabel: t('report.phone.total'),
		average: watched === null ? days : `${averageText(watched, t)} · ${days}`,
		days: phone.days.map((day, index) => dayView(day, index, scale, t)),
		over: over === null ? null : over.days === 0 ? t('report.phone.over.none') : plural(t, 'report.phone.over', over.of, { over: over.days, apps: listText(over.apps, t) }),
		anyOver: over !== null && over.days > 0,
		figures: figuresOf(phone, t),
	};
}

function averageText({ sum, days }: WeekFigure, t: Translator): string {
	const average = sum / days;
	return average > 0 && average < 1 ? t('report.phone.average.under') : t('report.phone.average', { duration: duration(Math.round(average), t) });
}

function figuresOf(phone: PhoneWeek, t: Translator): FigureView[] {
	const view = (key: FigureView['key'], figure: WeekFigure | null, text: (sum: number) => string): FigureView => ({
		key,
		label: t(`report.figure.${key}`),
		value: figure === null ? t('report.figure.none') : text(figure.sum),
		days: figure !== null && figure.days < phone.daysWithNote ? daysOf(figure.days, t) : null,
		missing: figure === null,
	});
	return [
		view('screen', phone.screen, (minutes) => duration(minutes, t)),
		view('unlocks', phone.unlocks, (count) => grouped(count, t)),
		view('notifications', phone.notifications, (count) => grouped(count, t)),
		view('focus', phone.focus, (minutes) => duration(minutes, t)),
	];
}

function dayView({ date, note }: PhoneDay, index: number, scale: number, t: Translator): PhoneDayView {
	// The strip starts on Sunday; the names of the days are counted from Monday.
	const weekday = (index + DAYS_PER_WEEK - 1) % DAYS_PER_WEEK;
	const words = { weekday: weekdayLong(weekday, t), date: dayMonth(date, t) };
	const shared = { key: date, label: weekdayShort(weekday, t), date: String(Number(date.slice(8, 10))) };
	if (note === null || note.screenMinutes === null) return { ...shared, value: '', height: 0, over: false, missing: true, text: t('report.day.none', words) };
	const exceeded = note.exceeded ?? [];
	const over = exceeded.length > 0;
	const minutes = { ...words, duration: duration(note.screenMinutes, t) };
	return {
		...shared,
		value: String(note.screenMinutes),
		height: twoDecimals((note.screenMinutes / scale) * 100),
		over,
		missing: false,
		text: over ? t('report.day.over', { ...minutes, apps: listText(exceeded, t) }) : t('report.day', minutes),
	};
}

function moneyView(cheshbon: CheshbonReport | null, t: Translator): MoneyView {
	const title = t('report.money.title');
	if (cheshbon === null) return { kind: 'none', title, source: CHESHBON, text: t('report.money.never') };
	if (cheshbon.money === null) return { kind: 'none', title, source: CHESHBON, text: t(cheshbon.weeklyOnly ? 'report.money.weeklyOnly' : 'report.money.missing') };
	const { spent, income, net, days, categories } = cheshbon.money;
	return {
		kind: 'data',
		title,
		source: CHESHBON,
		rows: [
			{ label: t('report.money.spent'), value: moneyText(spent, t) },
			{ label: t('report.money.income'), value: moneyText(income, t) },
		],
		net: { label: t('report.money.net'), value: moneyText(net, t) },
		days: notedDays(days, t),
		categories: categoriesView(categories, days, t),
	};
}

function categoriesView(categories: CategoryWeek | null, moneyDays: number, t: Translator): CategoriesView | null {
	const title = t('report.money.categories');
	if (categories === null) return { title, items: [], none: t('report.money.categories.none') };
	const total = categories.items.reduce((sum, category) => sum + category.spent, 0);
	if (total === 0) return null;
	return {
		title: categories.days < moneyDays ? `${title} (${daysOf(categories.days, t)})` : title,
		items: categories.items.map(({ id, name, spent }) => {
			const share = (spent / total) * 100;
			return { key: id, name, amount: moneyText(spent, t), share: share < 1 ? '<1%' : `${Math.round(share)}%`, width: twoDecimals(share) };
		}),
		none: null,
	};
}

/**
 * The folded line: the phone and the spending of the week, each only when it has data; a spending
 * that lacks days says so. It opens the line in sentence case ("Gastos $ 412.300") when the phone has no part.
 */
function summaryOf(report: WeekReport, t: Translator): string[] {
	const watched = report.kairos?.phone.watched ?? null;
	const money = report.cheshbon?.money ?? null;
	const phonePart = watched === null ? [] : [t('report.fold.phone', { total: duration(watched.sum, t) })];
	const moneyKey = phonePart.length > 0 ? 'report.fold.money' : 'report.fold.moneyFirst';
	const moneyPart = money === null ? [] : [t(moneyKey, { amount: moneyText(money.spent, t) }) + (money.days < DAYS_PER_WEEK ? ` (${daysOf(money.days, t)})` : '')];
	const parts = [...phonePart, ...moneyPart];
	return parts.length > 0 ? parts : [t('report.fold.none')];
}

/** "7 días con nota", or "5 de 7 días con nota" when some are missing (weekly-letter S3). */
function notedDays(days: number, t: Translator): string {
	return days === DAYS_PER_WEEK ? t('report.days.all') : t('report.days.some', { count: days });
}

/** "5 de 7 días". */
function daysOf(days: number, t: Translator): string {
	return t('report.days.of', { count: days });
}

/** "La semana pasada, del 8 al 14 de noviembre", or "del 29 de noviembre al 5 de diciembre" across two months. */
function periodText(start: string, end: string, today: string, t: Translator): string {
	if (start.slice(0, 7) !== end.slice(0, 7)) return t('report.period.span', { start: longDate(start, today, t), end: longDate(end, today, t) });
	return t('report.period', { startDay: Number(start.slice(8, 10)), endDay: Number(end.slice(8, 10)), endMonth: monthLong(end, t) });
}

/** "6 h 35 min", "2 h", "3 min". */
function duration(minutes: number, t: Translator): string {
	const hours = Math.floor(minutes / MINUTES_PER_HOUR);
	const rest = minutes % MINUTES_PER_HOUR;
	if (hours === 0) return t('report.duration.minutes', { minutes: rest });
	return rest === 0 ? t('report.duration.hours', { hours }) : t('report.duration.hoursMinutes', { hours, minutes: rest });
}

/** "$ 412.300", "−$ 412.300": whole pesos, grouped by thousands, the minus sign of the chronicle. */
function moneyText(amount: number, t: Translator): string {
	const digits = grouped(Math.abs(Math.round(amount)), t);
	return amount < 0 ? t('report.money.amount.negative', { amount: digits }) : t('report.money.amount', { amount: digits });
}

/** "1.234": a whole number grouped by thousands. */
function grouped(value: number, t: Translator): string {
	return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, t('report.money.group'));
}

/** "Instagram y YouTube", "A, B y C". */
function listText(names: readonly string[], t: Translator): string {
	if (names.length <= 1) return names.join('');
	return t('chronicle.and', { list: names.slice(0, -1).join(', '), last: names[names.length - 1] ?? '' });
}

function twoDecimals(value: number): number {
	return Math.round(value * 100) / 100;
}
