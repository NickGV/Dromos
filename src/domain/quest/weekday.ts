/** The weekday of a calendar day `YYYY-MM-DD`, 0 (Sunday) to 6 (Saturday), read through UTC so no time zone moves it. */
export function weekdayOf(day: string): number {
	return new Date(`${day}T00:00:00Z`).getUTCDay();
}
