import { describe, expect, it } from 'vitest';
import { serverAddress } from '../../../src/adapters/server/serverAddress';

describe('serverAddress (H3 S2)', () => {
	it.each([
		['https://game.example.org', 'https://game.example.org'],
		['  https://game.example.org/  ', 'https://game.example.org'],
		['https://game.example.org//', 'https://game.example.org'],
		['https://game.example.org/v1', 'https://game.example.org'],
		['https://game.example.org/v1/', 'https://game.example.org'],
		['https://example.org/dromos/', 'https://example.org/dromos'],
		['https://game.example.org/?a=1#b', 'https://game.example.org'],
		['HTTPS://Game.Example.org', 'https://game.example.org'],
	])('%s is read as %s', (typed, address) => {
		expect(serverAddress(typed)).toBe(address);
	});

	it.each([
		['http://localhost:3000', 'http://localhost:3000'],
		['http://127.0.0.1:3000/', 'http://127.0.0.1:3000'],
		['http://[::1]:3000', 'http://[::1]:3000'],
	])('takes http for this same device: %s', (typed, address) => {
		expect(serverAddress(typed)).toBe(address);
	});

	it.each([
		'',
		'   ',
		'game.example.org',
		'http://game.example.org',
		'http://localhost.example.org',
		'http://192.168.1.10:3000',
		'ftp://game.example.org',
		'javascript:alert(1)',
		'https://',
		'https://user:secret@game.example.org',
		'https://user@game.example.org',
	])('does not take %j', (typed) => {
		expect(serverAddress(typed)).toBeNull();
	});
});
