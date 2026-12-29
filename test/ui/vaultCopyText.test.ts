import { describe, expect, it } from 'vitest';
import { createTranslator } from '../../src/i18n';
import { copyRefusalText, vaultCopyText } from '../../src/ui/presenters/vaultCopyText';

const t = createTranslator('en');
const now = new Date('2026-12-29T15:00:00.000Z');
const copiedAt = new Date('2026-12-29T14:48:00.000Z');
const WHAT = 'Writes your progress into the notes of the vault: the ledger, the purse, Character.md and the skills. Turn it on in one device only.';
const BEHIND = 'Your notes hold more progress than the game on your server, so nothing was written over them. Import your history into the server first.';

describe('the copy in the vault, in the settings (H3 S14)', () => {
	it('says what it does while it is off or has not copied yet', () => {
		expect(vaultCopyText({ kind: 'off' }, now, t)).toBe(WHAT);
		expect(vaultCopyText({ kind: 'on', copiedAt: null, trouble: null }, now, t)).toBe(WHAT);
	});

	it('says when the last whole copy was', () => {
		expect(vaultCopyText({ kind: 'on', copiedAt, trouble: null }, now, t)).toBe(`${WHAT} Last copy: 12 min ago.`);
	});

	it.each([
		['partial', 'Some note could not be written; the next sync tries again.'],
		['skills-ahead', 'A skill note holds more progress than your server and was left as it is.'],
		['no-answer', 'Your server did not answer the last time.'],
		['no-character', 'There is no Character.md in the Dromos folder of these settings, so nothing was written.'],
		['behind', BEHIND],
	] as const)('says what happened the last time: %s', (trouble, text) => {
		expect(vaultCopyText({ kind: 'on', copiedAt, trouble }, now, t)).toBe(`${WHAT} Last copy: 12 min ago. ${text}`);
	});

	it('says why it was not turned on', () => {
		expect(copyRefusalText('behind', t)).toBe(`Not turned on. ${BEHIND}`);
	});
});
