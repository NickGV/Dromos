import { describe, expect, it } from 'vitest';
import { isCalendarDate, isoWeekLabel, isoWeekStart, lastCompleteWeek, weekReport, type AppNotes, type KairosDay, type SpendingNote } from '../../../src/domain';
import { dailyNote, kairosDay as day, weeklyNote } from '../../fakes/appNotes';

/** A Tuesday: the last complete week is Sunday 8 to Saturday 14. */
const TODAY = '2026-11-17';

function notes(kairos: readonly KairosDay[], cheshbon: readonly SpendingNote[] = []): AppNotes {
	return { kairos, cheshbon };
}

// weekly-letter S1: the card shows the letter's week, Sunday to Saturday, by the local date.
describe('lastCompleteWeek', () => {
	it('is Sunday 2026-11-08 to Saturday 2026-11-14 on Tuesday 2026-11-17', () => {
		expect(lastCompleteWeek(TODAY)).toEqual({
			start: '2026-11-08',
			end: '2026-11-14',
			dates: ['2026-11-08', '2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13', '2026-11-14'],
		});
	});

	it('turns on Sunday, the day the letter comes, and not on Saturday, whose own week is not over yet', () => {
		expect(lastCompleteWeek('2026-12-26')).toMatchObject({ start: '2026-12-13', end: '2026-12-19' });
		expect(lastCompleteWeek('2026-12-27')).toMatchObject({ start: '2026-12-20', end: '2026-12-26' });
		expect(lastCompleteWeek('2026-12-28')).toMatchObject({ start: '2026-12-20', end: '2026-12-26' });
	});

	it('crosses the new year', () => {
		expect(lastCompleteWeek('2027-01-03')).toMatchObject({ start: '2026-12-27', end: '2027-01-02' });
	});
});

// Cheshbon's weekly periods are still ISO weeks, Monday to Sunday.
describe('ISO week labels', () => {
	it('names the week of a day and finds the Monday of a label', () => {
		expect(isoWeekLabel('2026-11-13')).toBe('2026-W46');
		expect(isoWeekStart('2026-W46')).toBe('2026-11-09');
		expect(isoWeekStart('2026-W53')).toBe('2026-12-28');
		expect(isoWeekLabel('2027-01-04')).toBe('2027-W01');
		expect(isoWeekLabel('2024-12-30')).toBe('2025-W01');
	});

	it('has no Monday for a label that is not a week', () => {
		for (const label of ['2025-W53', '2026-W00', '2026-W54', '2026-46', 'W46', '2026-11-16']) expect(isoWeekStart(label), label).toBeNull();
	});

	it('takes only real calendar days', () => {
		expect(isCalendarDate('2026-11-13')).toBe(true);
		for (const value of ['2026-02-30', '2026-13-01', '2026-11-13T08:00', '13/11/2026', '', 20261113, null]) expect(isCalendarDate(value), String(value)).toBe(false);
	});
});

describe('weekReport: the phone of the week from Kairos', () => {
	const FULL = [
		day('2026-11-08', 64),
		day('2026-11-09', 38),
		day('2026-11-10', 52),
		day('2026-11-11', 71, ['Instagram']),
		day('2026-11-12', 45),
		day('2026-11-13', 29),
		day('2026-11-14', 96, ['Instagram', 'YouTube']),
	];

	it('adds the minutes in watched apps, counts the days over a free limit and names those apps once', () => {
		const phone = weekReport(notes(FULL), TODAY).kairos?.phone;

		expect(phone).toMatchObject({ daysWithNote: 7, watched: { sum: 395, days: 7 }, over: { days: 2, of: 7, apps: ['Instagram', 'YouTube'] } });
		expect(phone?.days.map((entry) => entry.date)).toEqual(lastCompleteWeek(TODAY).dates);
	});

	// S2, on the real week 2026-12-20 to 2026-12-26.
	it('adds the total screen time, the unlocks, the notifications and the focus', () => {
		const week: readonly (readonly [string, number, number, number, number])[] = [
			['2026-12-20', 35, 254, 41, 43],
			['2026-12-21', 47, 167, 69, 100],
			['2026-12-22', 47, 286, 70, 75],
			['2026-12-23', 31, 192, 66, 95],
			['2026-12-24', 31, 251, 77, 65],
			['2026-12-25', 31, 342, 22, 63],
			['2026-12-26', 1, 190, 39, 61],
		];
		const days = week.map(([date, watched, totalScreenMinutes, unlocks, notifications]) => day(date, watched, ['YouTube'], { totalScreenMinutes, unlocks, notifications, focusMinutes: 0 }));

		expect(weekReport(notes(days), '2026-12-28').kairos?.phone).toMatchObject({
			watched: { sum: 223, days: 7 },
			screen: { sum: 1682, days: 7 },
			unlocks: { sum: 384, days: 7 },
			notifications: { sum: 502, days: 7 },
			focus: { sum: 0, days: 7 },
			over: { days: 7, of: 7, apps: ['YouTube'] },
		});
	});

	// S3: missing is never a zero.
	it('leaves a day without a note as no data, and counts only the days with one', () => {
		const phone = weekReport(notes([day('2026-11-09', 0), day('2026-11-13', 3), day('2026-11-15', 40), day('2026-11-07', 50)]), TODAY).kairos?.phone;

		expect(phone?.days.map((entry) => entry.note?.screenMinutes ?? null)).toEqual([null, 0, null, null, null, 3, null]);
		expect(phone).toMatchObject({ daysWithNote: 2, watched: { sum: 3, days: 2 }, over: { days: 0, of: 2, apps: [] } });
	});

	it('counts each figure over the days that have it, and has none when no day does', () => {
		const phone = weekReport(notes([day('2026-11-09', 10, [], { totalScreenMinutes: null, focusMinutes: null }), day('2026-11-10', 20, [], { totalScreenMinutes: 120, focusMinutes: null })]), TODAY).kairos?.phone;

		expect(phone).toMatchObject({ daysWithNote: 2, watched: { sum: 30, days: 2 }, screen: { sum: 120, days: 1 } });
		expect(phone?.focus).toBeNull();
	});

	it('does not count a day whose limits are unknown as one under them', () => {
		const unknown = { ...day('2026-11-10', 20), exceeded: null };

		expect(weekReport(notes([day('2026-11-09', 10, ['RVX']), unknown]), TODAY).kairos?.phone.over).toEqual({ days: 1, of: 1, apps: ['RVX'] });
		expect(weekReport(notes([unknown]), TODAY).kairos?.phone.over).toBeNull();
	});

	it('counts one day per date when a copy of the note was read too', () => {
		const phone = weekReport(notes([day('2026-11-13', 3), day('2026-11-13', 300, ['YouTube'])]), TODAY).kairos?.phone;

		expect(phone).toMatchObject({ daysWithNote: 1, watched: { sum: 3, days: 1 }, over: { days: 0, of: 1 } });
	});

	it('has a week with no note at all when Kairos wrote only other weeks', () => {
		const phone = weekReport(notes([day('2026-11-02', 10)]), TODAY).kairos?.phone;

		expect(phone).toMatchObject({ daysWithNote: 0, watched: null, screen: null, unlocks: null, notifications: null, focus: null, over: null });
		expect(phone?.days.every((entry) => entry.note === null)).toBe(true);
	});
});

// app-reports S2: Kairos is late when its newest day is older than the day before yesterday.
describe('weekReport: when Kairos is late', () => {
	it('is late on 2026-11-17 when its newest note is from 2026-11-13 or 14, in any week', () => {
		expect(weekReport(notes([day('2026-11-09', 0), day('2026-11-13', 3)]), TODAY).kairos).toMatchObject({ newest: '2026-11-13', late: true });
		expect(weekReport(notes([day('2026-11-14', 3)]), TODAY).kairos).toMatchObject({ newest: '2026-11-14', late: true });
	});

	it('is not late while its newest note is from the day before yesterday or later', () => {
		expect(weekReport(notes([day('2026-11-15', 3)]), TODAY).kairos).toMatchObject({ newest: '2026-11-15', late: false });
		expect(weekReport(notes([day('2026-11-16', 3), day('2026-11-01', 1)]), TODAY).kairos).toMatchObject({ newest: '2026-11-16', late: false });
	});
});

// S1: the money is added from Cheshbon's daily notes, never taken from a weekly one.
describe('weekReport: the money of the week from Cheshbon', () => {
	it('adds spent, income and net of the daily notes inside the week, and counts them', () => {
		const report = weekReport(notes([], [dailyNote('2026-11-07', 999), dailyNote('2026-11-08', 1000, 500), dailyNote('2026-11-12', 0), dailyNote('2026-11-14', 2000, 0, { net: -1500 }), dailyNote('2026-11-15', 999)]), TODAY);

		expect(report.cheshbon?.money).toMatchObject({ spent: 3000, income: 500, net: -2000, days: 3 });
	});

	it('leaves out a day whose amounts are not all there, instead of counting it as zero', () => {
		const report = weekReport(notes([], [dailyNote('2026-11-08', 1000), dailyNote('2026-11-09', 700, 0, { income: null })]), TODAY);

		expect(report.cheshbon?.money).toMatchObject({ spent: 1000, income: 0, net: -1000, days: 1 });
		expect(weekReport(notes([], [dailyNote('2026-11-09', 700, 0, { spent: null })]), TODAY).cheshbon?.money).toBeNull();
	});

	it('counts one note per day when a copy was read too', () => {
		expect(weekReport(notes([], [dailyNote('2026-11-09', 700), dailyNote('2026-11-09', 9000)]), TODAY).cheshbon?.money).toMatchObject({ spent: 700, days: 1 });
	});

	it('has no money and no weekly note when Cheshbon wrote only other days', () => {
		expect(weekReport(notes([], [dailyNote('2026-11-16', 5000)]), TODAY).cheshbon).toMatchObject({ money: null, weeklyOnly: false });
	});
});

describe('weekReport: the categories of the week (S2)', () => {
	const other = (spent: number) => ({ id: 'cat_other', name: 'Otros', spent });
	const food = (spent: number, name = 'Comida') => ({ id: 'cat_food', name, spent });

	it('adds them by id over the days, the largest first, with the newest name', () => {
		const report = weekReport(notes([], [dailyNote('2026-11-10', 300, 0, { categories: [food(300, 'Food')] }), dailyNote('2026-11-09', 1000, 0, { categories: [food(100, 'Old name'), other(900)] })]), TODAY);

		expect(report.cheshbon?.money?.categories).toEqual({ items: [other(900), food(400, 'Food')], days: 2 });
	});

	it('leaves out a category nothing was spent in', () => {
		expect(weekReport(notes([], [dailyNote('2026-11-09', 5, 0, { categories: [food(5), other(0)] })]), TODAY).cheshbon?.money?.categories?.items).toEqual([food(5)]);
	});

	it('counts only the days that have categories, and has none when no day does', () => {
		const old = dailyNote('2026-11-09', 1000, 0, { categories: null });

		expect(weekReport(notes([], [old, dailyNote('2026-11-10', 5, 0, { categories: [food(5)] })]), TODAY).cheshbon?.money).toMatchObject({ days: 2, categories: { items: [food(5)], days: 1 } });
		expect(weekReport(notes([], [old]), TODAY).cheshbon?.money?.categories).toBeNull();
	});
});

// S4: a Monday-to-Sunday note cannot be split into this week.
describe('weekReport: a week with a weekly note only', () => {
	const W46 = weeklyNote('2026-W46', '2026-11-09', '2026-11-15', 412300);

	it('has no money, and says Cheshbon wrote the week as a whole', () => {
		expect(weekReport(notes([], [W46]), TODAY).cheshbon).toMatchObject({ money: null, weeklyOnly: true });
	});

	it('says so on Sunday too, when only the note of the week before touches it', () => {
		expect(weekReport(notes([], [weeklyNote('2026-W51', '2026-12-14', '2026-12-20')]), '2026-12-27').cheshbon).toMatchObject({ money: null, weeklyOnly: true });
	});

	it('does not say so of a weekly note of another week', () => {
		expect(weekReport(notes([], [weeklyNote('2026-W44', '2026-10-26', '2026-11-01')]), TODAY).cheshbon).toMatchObject({ money: null, weeklyOnly: false });
	});

	it('uses the daily notes alone when there are both', () => {
		expect(weekReport(notes([], [W46, dailyNote('2026-11-14', 10)]), TODAY).cheshbon).toMatchObject({ money: { spent: 10, days: 1 }, weeklyOnly: false });
	});
});

// S5: Cheshbon is late by its newest note, of either kind.
describe('weekReport: when Cheshbon is late', () => {
	it('is late when its newest weekly note ended nine days before, and not eight', () => {
		const w45 = weeklyNote('2026-W45', '2026-11-02', '2026-11-08');

		expect(weekReport(notes([], [w45]), TODAY).cheshbon).toMatchObject({ newest: { date: '2026-11-02', weekly: true }, late: true });
		expect(weekReport(notes([], [w45]), '2026-11-16').cheshbon).toMatchObject({ late: false });
		expect(weekReport(notes([], [w45, weeklyNote('2026-W46', '2026-11-09', '2026-11-15')]), TODAY).cheshbon).toMatchObject({ newest: { date: '2026-11-09', weekly: true }, late: false });
	});

	it('is late when its newest daily note is older than the day before yesterday', () => {
		expect(weekReport(notes([], [dailyNote('2026-11-14', 1)]), TODAY).cheshbon).toMatchObject({ newest: { date: '2026-11-14', weekly: false }, late: true });
		expect(weekReport(notes([], [dailyNote('2026-11-15', 1)]), TODAY).cheshbon).toMatchObject({ newest: { date: '2026-11-15', weekly: false }, late: false });
	});

	it('goes by the newest of both kinds after a change of cadence, the day before the week that ends with it', () => {
		const w01 = weeklyNote('2027-W01', '2027-01-04', '2027-01-10');

		expect(weekReport(notes([], [w01, dailyNote('2027-01-10', 1)]), '2027-01-12').cheshbon).toMatchObject({ newest: { date: '2027-01-10', weekly: false }, late: false });
		expect(weekReport(notes([], [w01, dailyNote('2027-01-06', 1)]), '2027-01-12').cheshbon).toMatchObject({ newest: { date: '2027-01-04', weekly: true }, late: false });
	});

	it('reads the week of a note without `start` or `end` from its period', () => {
		const note = { ...weeklyNote('2026-W45', '', ''), start: null, end: null };

		expect(weekReport(notes([], [note]), TODAY).cheshbon).toMatchObject({ newest: { date: '2026-11-02', weekly: true }, late: true });
	});
});

describe('weekReport: an app that never wrote', () => {
	it('has neither app when neither wrote a note', () => {
		expect(weekReport(notes([]), TODAY)).toMatchObject({ week: { start: '2026-11-08' }, kairos: null, cheshbon: null });
	});

	it('has only the app that wrote', () => {
		expect(weekReport(notes([day('2026-11-13', 3)]), TODAY).cheshbon).toBeNull();
		expect(weekReport(notes([], [dailyNote('2026-11-16', 0)]), TODAY).kairos).toBeNull();
	});
});
