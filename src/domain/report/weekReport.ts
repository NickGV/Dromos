import { daysSince } from '../campaign/staleness';
import { isWeekPeriod, type AppNotes, type CategorySpend, type KairosDay, type SpendingNote } from './AppNotes';
import { addDays, isoWeekStart, lastCompleteWeek, type ReportWeek } from './isoWeek';

/**
 * Both apps write yesterday's note every day, so a newest day older than the day before yesterday
 * means the app stopped writing (app-reports S2, weekly-letter S5).
 */
const DAILY_LATE_AFTER_DAYS = 2;
/** Cheshbon's weekly note arrives on Monday morning: one that ended more than 8 days ago is late (app-reports S2). */
const WEEKLY_LATE_AFTER_DAYS = 8;
const DAYS_PER_WEEK = 7;

/** One day of the week's phone strip: Kairos's note for it, or `null` for no data, never a zero. */
export interface PhoneDay {
	readonly date: string;
	readonly note: KairosDay | null;
}

/** A figure of the week: its sum, and over how many days, since a day without it adds nothing (weekly-letter S3). */
export interface WeekFigure {
	readonly sum: number;
	readonly days: number;
}

/** The days over a free limit, out of the days whose note says which apps went over. */
export interface OverLimit {
	readonly days: number;
	readonly of: number;
	/** The apps that went over, each once, in the order the week met them. */
	readonly apps: readonly string[];
}

/** The phone of the week, from the Kairos days inside it. A figure no day has is `null`. */
export interface PhoneWeek {
	/** Sunday first, all seven. */
	readonly days: readonly PhoneDay[];
	readonly daysWithNote: number;
	/** Minutes in watched apps. */
	readonly watched: WeekFigure | null;
	/** Minutes of screen in every app. */
	readonly screen: WeekFigure | null;
	readonly unlocks: WeekFigure | null;
	readonly notifications: WeekFigure | null;
	/** Minutes of focus. */
	readonly focus: WeekFigure | null;
	readonly over: OverLimit | null;
}

/** Kairos in the report: present only once it has written some `kairos-day` note. */
export interface KairosReport {
	readonly phone: PhoneWeek;
	/** Its newest day, in any week. */
	readonly newest: string;
	readonly late: boolean;
}

/** What the week spent by category, largest first, from the `days` whose note has categories. */
export interface CategoryWeek {
	readonly items: readonly CategorySpend[];
	readonly days: number;
}

/** The money of the week, added from Cheshbon's daily notes inside it. */
export interface MoneyWeek {
	readonly spent: number;
	readonly income: number;
	readonly net: number;
	/** The daily notes added, 1 to 7. */
	readonly days: number;
	/** `null` when no note of the week has categories. */
	readonly categories: CategoryWeek | null;
}

/** Cheshbon in the report: present only once it has written some `cheshbon-spending-note`. */
export interface CheshbonReport {
	/** `null` when Cheshbon wrote no daily note for the week. */
	readonly money: MoneyWeek | null;
	/** No daily note, but a Monday-to-Sunday one that touches the week and cannot be split into it (weekly-letter S4). */
	readonly weeklyOnly: boolean;
	/** Its newest note: the day of a daily one, the Monday of a weekly one. */
	readonly newest: { readonly date: string; readonly weekly: boolean };
	readonly late: boolean;
}

/**
 * The card "Your week" (weekly-letter S1): the last complete week, Sunday to Saturday, its phone and
 * its money. An app that never wrote a note of its type is `null`; when both are, there is nothing to show.
 */
export interface WeekReport {
	readonly week: ReportWeek;
	readonly kairos: KairosReport | null;
	readonly cheshbon: CheshbonReport | null;
}

/** The report of the last complete week before `today`, read from the notes both apps wrote. */
export function weekReport(notes: AppNotes, today: string): WeekReport {
	const week = lastCompleteWeek(today);
	return { week, kairos: kairosReport(notes.kairos, week, today), cheshbon: cheshbonReport(notes.cheshbon, week, today) };
}

function kairosReport(days: readonly KairosDay[], week: ReportWeek, today: string): KairosReport | null {
	if (days.length === 0) return null;
	const byDate = firstBy(days, (day) => day.date);
	const newest = [...byDate.keys()].reduce((latest, date) => (date > latest ? date : latest));
	return { phone: phoneWeek(week, byDate), newest, late: newest < addDays(today, -DAILY_LATE_AFTER_DAYS) };
}

function phoneWeek(week: ReportWeek, byDate: ReadonlyMap<string, KairosDay>): PhoneWeek {
	const days = week.dates.map((date): PhoneDay => ({ date, note: byDate.get(date) ?? null }));
	const noted = days.flatMap((day) => (day.note ? [day.note] : []));
	return {
		days,
		daysWithNote: noted.length,
		watched: figure(noted.map((note) => note.screenMinutes)),
		screen: figure(noted.map((note) => note.totalScreenMinutes)),
		unlocks: figure(noted.map((note) => note.unlocks)),
		notifications: figure(noted.map((note) => note.notifications)),
		focus: figure(noted.map((note) => note.focusMinutes)),
		over: overLimit(noted.flatMap((note) => (note.exceeded ? [note.exceeded] : []))),
	};
}

/** The sum of the values there are, and how many they are; `null` when there is none. */
function figure(values: readonly (number | null)[]): WeekFigure | null {
	const known = values.filter((value): value is number => value !== null);
	return known.length === 0 ? null : { sum: known.reduce((sum, value) => sum + value, 0), days: known.length };
}

function overLimit(exceeded: readonly (readonly string[])[]): OverLimit | null {
	if (exceeded.length === 0) return null;
	return { days: exceeded.filter((apps) => apps.length > 0).length, of: exceeded.length, apps: [...new Set(exceeded.flat())] };
}

function cheshbonReport(notes: readonly SpendingNote[], week: ReportWeek, today: string): CheshbonReport | null {
	const spans = [...firstBy(notes, (note) => note.period).values()].flatMap((note) => spanOf(note) ?? []);
	const [first, ...others] = spans;
	if (first === undefined) return null;
	// On the same last day the daily note is the newer: it is what Cheshbon writes after a change of cadence.
	const newest = others.reduce((latest, span) => (span.end > latest.end || (span.end === latest.end && !span.weekly) ? span : latest), first);
	const money = moneyWeek(spans.filter((span) => !span.weekly && week.dates.includes(span.start)).map((span) => span.note));
	return {
		money,
		weeklyOnly: money === null && spans.some((span) => span.weekly && span.start <= week.end && span.end >= week.start),
		newest: { date: newest.start, weekly: newest.weekly },
		late: daysSince(newest.end, today) > (newest.weekly ? WEEKLY_LATE_AFTER_DAYS : DAILY_LATE_AFTER_DAYS),
	};
}

/** The days a Cheshbon note covers. */
interface NoteSpan {
	readonly note: SpendingNote;
	readonly weekly: boolean;
	readonly start: string;
	readonly end: string;
}

function spanOf(note: SpendingNote): NoteSpan | null {
	if (!isWeekPeriod(note.period)) return { note, weekly: false, start: note.period, end: note.period };
	const start = note.start ?? isoWeekStart(note.period);
	return start === null ? null : { note, weekly: true, start, end: note.end ?? addDays(start, DAYS_PER_WEEK - 1) };
}

/** Adds the daily notes of the week. Cheshbon writes the three amounts together, so a day without one of them has no data. */
function moneyWeek(notes: readonly SpendingNote[]): MoneyWeek | null {
	const days = notes.flatMap(({ spent, income, net }) => (spent === null || income === null || net === null ? [] : [{ spent, income, net }]));
	if (days.length === 0) return null;
	const sum = (amount: (day: (typeof days)[number]) => number): number => days.reduce((total, day) => total + amount(day), 0);
	return { spent: sum((day) => day.spent), income: sum((day) => day.income), net: sum((day) => day.net), days: days.length, categories: categoryWeek(notes) };
}

/** Adds the categories by `id`, since a name can change: the one shown is the newest day's. */
function categoryWeek(notes: readonly SpendingNote[]): CategoryWeek | null {
	const byDay = [...notes].sort((a, b) => (a.period < b.period ? -1 : 1)).flatMap((note) => (note.categories ? [note.categories] : []));
	if (byDay.length === 0) return null;
	const totals = new Map<string, CategorySpend>();
	for (const { id, name, spent } of byDay.flat()) totals.set(id, { id, name, spent: (totals.get(id)?.spent ?? 0) + spent });
	return { items: [...totals.values()].filter((category) => category.spent > 0).sort((a, b) => b.spent - a.spent), days: byDay.length };
}

/** The first item of each key: a copy of a note never counts twice. */
function firstBy<T>(items: readonly T[], key: (item: T) => string): Map<string, T> {
	const kept = new Map<string, T>();
	for (const item of items) if (!kept.has(key(item))) kept.set(key(item), item);
	return kept;
}
