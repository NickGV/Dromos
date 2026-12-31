import { describe, expect, it } from 'vitest';
import type { ServerCheck } from '../../src/application/CheckServer';
import { createTranslator, LANGUAGES } from '../../src/i18n';
import { GAME_SERVER_FAILURES, type ServerPermission } from '../../src/ports';
import { serverCheckText, serverFailureText } from '../../src/ui/presenters/serverCheckView';

const en = createTranslator('en');
const connected = (...permissions: ServerPermission[]): ServerCheck => ({ kind: 'connected', key: { name: 'phone', permissions } });

describe('serverCheckText (H3 S2)', () => {
	it('says whose key it is when it can do everything Dromos needs', () => {
		expect(serverCheckText(connected('read', 'play', 'edit'), en)).toBe('Connected with the key “phone”: it can read, play and edit.');
		expect(serverCheckText(connected('read', 'play', 'edit', 'admin'), en)).toBe('Connected with the key “phone”: it can read, play and edit.');
	});

	it('says what the key cannot do', () => {
		expect(serverCheckText(connected('read'), en)).toBe('Connected with the key “phone”, but it cannot: play, edit. Dromos needs a key that can read, play and edit.');
		expect(serverCheckText(connected('play', 'edit'), en)).toBe('Connected with the key “phone”, but it cannot: read. Dromos needs a key that can read, play and edit.');
	});

	it('says what is missing, or why it failed', () => {
		expect(serverCheckText({ kind: 'not-configured' }, en)).toBe('Write the address, the user ID and the key first.');
		expect(serverCheckText({ kind: 'failed', failure: 'unauthorized', retryAfterSeconds: null }, en)).toBe('The server does not accept that user ID and key.');
		expect(serverCheckText({ kind: 'failed', failure: 'rate-limited', retryAfterSeconds: 9 }, en)).toBe('Too many requests to the server. Wait 9 seconds.');
	});
});

describe('serverFailureText (H3 S3)', () => {
	it('has a text of its own for each failure in every language', () => {
		for (const language of LANGUAGES) {
			const texts = GAME_SERVER_FAILURES.map((kind) => serverFailureText({ kind, retryAfterSeconds: null }, createTranslator(language)));

			expect(new Set(texts).size).toBe(GAME_SERVER_FAILURES.length);
			expect(texts.join(' ')).not.toMatch(/[{}]/);
		}
	});
});
