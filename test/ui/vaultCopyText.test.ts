import { describe, expect, it } from 'vitest';
import { createTranslator } from '../../src/i18n';
import { copyRefusalText, vaultCopyText } from '../../src/ui/presenters/vaultCopyText';

const t = createTranslator('en');
const now = new Date('2026-12-29T15:00:00.000Z');
const copiedAt = new Date('2026-12-29T14:48:00.000Z');
const WHAT = 'Writes your progress into the notes of the vault: the ledger, the purse, Character.md and the skills. Turn it on in one device only.';

describe('the copy in the vault, in the settings (H3 S14)', () => {
	it('says what it does while it is off or has not copied yet', () => {
		expect(vaultCopyText({ kind: 'off' }, now, t)).toBe(WHAT);
		expect(vaultCopyText({ kind: 'on', copiedAt: null, failed: false }, now, t)).toBe(WHAT);
	});

	it('says when the last whole copy was, and that the last try was not whole', () => {
		expect(vaultCopyText({ kind: 'on', copiedAt, failed: false }, now, t)).toBe(`${WHAT} Last copy: 12 min ago.`);
		expect(vaultCopyText({ kind: 'on', copiedAt, failed: true }, now, t)).toBe(`${WHAT} Last copy: 12 min ago. The last try could not write everything; the next sync tries again.`);
	});

	it('says why it was not turned on', () => {
		expect(copyRefusalText('on', t)).toBeNull();
		expect(copyRefusalText('no-history', t)).toBe('Not turned on: the game on your server does not go back as far as the ledger of your vault, and the copy would write over your progress. Import your history first.');
		expect(copyRefusalText('no-answer', t)).toBe('Not turned on: your server did not answer. Try again when the connection works.');
	});
});
