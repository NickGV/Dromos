import type { KairosDay, SpendingNote } from '../../src/domain';

/** A Kairos day with every figure; `more` changes the ones a test is about. */
export function kairosDay(date: string, screenMinutes: number | null, exceeded: readonly string[] = [], more: Partial<KairosDay> = {}): KairosDay {
	return { date, screenMinutes, totalScreenMinutes: 200, unlocks: 50, notifications: 80, focusMinutes: 0, underLimit: [], exceeded, ...more };
}

/** A daily Cheshbon note: `net` is what the two amounts leave unless `more` says otherwise. */
export function dailyNote(date: string, spent: number, income = 0, more: Partial<SpendingNote> = {}): SpendingNote {
	return { period: date, start: date, end: date, spent, income, net: income - spent, categories: [], ...more };
}

/** A weekly Cheshbon note, Monday to Sunday. */
export function weeklyNote(period: string, start: string, end: string, spent = 0, income = 0): SpendingNote {
	return { period, start, end, spent, income, net: income - spent, categories: [] };
}
