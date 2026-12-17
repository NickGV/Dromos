import { describe, expect, it } from 'vitest';
import { isLedgerDeviceName, ledgerDeviceName } from '../../../src/domain/ledger/deviceName';

// perf-improvements S1: "<desktop|phone|tablet>-<4 lowercase base36 chars>".
describe('ledgerDeviceName', () => {
	it('is the kind, a dash and four base36 characters drawn from the random source', () => {
		const draws = [0.5 / 36, 35.5 / 36, 10.5 / 36, 18.5 / 36];
		const random = () => draws.shift() ?? 0;

		expect(ledgerDeviceName('phone', random)).toBe('phone-0zai');
	});

	it.each(['desktop', 'phone', 'tablet'] as const)('keeps the %s kind', (kind) => {
		expect(ledgerDeviceName(kind, Math.random)).toMatch(new RegExp(`^${kind}-[0-9a-z]{4}$`));
	});
});

describe('isLedgerDeviceName', () => {
	it('accepts the generated form only', () => {
		expect(isLedgerDeviceName('tablet-a1b2')).toBe(true);
		expect(isLedgerDeviceName('laptop-a1b2')).toBe(false);
		expect(isLedgerDeviceName('phone-A1B2')).toBe(false);
		expect(isLedgerDeviceName('phone-a1b')).toBe(false);
		expect(isLedgerDeviceName(null)).toBe(false);
		expect(isLedgerDeviceName(42)).toBe(false);
	});
});
