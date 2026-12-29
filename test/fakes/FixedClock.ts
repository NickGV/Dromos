import type { Clock } from '../../src/ports';

/** Clock frozen at one instant and one local date, until the test moves the date. */
export class FixedClock implements Clock {
	constructor(
		private readonly instant: Date,
		private day: string,
	) {}

	today(): string {
		return this.day;
	}

	setToday(day: string): void {
		this.day = day;
	}

	now(): Date {
		return new Date(this.instant.getTime());
	}
}
