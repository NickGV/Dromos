import { describe, expect, it, vi } from 'vitest';
import { noteBody } from '../../../src/adapters/vault/letterMapper';
import { VaultLetterRepository } from '../../../src/adapters/vault/VaultLetterRepository';
import { fakeVaultApp, type FakeCache, type FakeVaultOptions } from '../../fakes/fakeVaultApp';

function repositoryOver(app: object): VaultLetterRepository {
	return new VaultLetterRepository(app as ConstructorParameters<typeof VaultLetterRepository>[0]);
}

function letter(start: unknown, end?: unknown): FakeCache {
	return { frontmatter: { type: 'dromos-letter', created: '2026-12-27', start, end } };
}

function text(body: string): string {
	return `---\ntype: dromos-letter\nstart: 2026-12-20\n---\n${body}`;
}

function newest(notes: Readonly<Record<string, FakeCache>>, bodies: FakeVaultOptions['bodies'] = {}) {
	return repositoryOver(fakeVaultApp(notes, { bodies: { ...Object.fromEntries(Object.keys(notes).map((path) => [path, text(`Letter of ${path}`)])), ...bodies } })).newest();
}

// weekly-letter S6: the letter is read by `type`, never by folder, and never written.
describe('VaultLetterRepository', () => {
	it('gives the newest letter by its `start`, with its week and its text without the frontmatter', async () => {
		const path = 'Dromos/Letters/2026-12-20.md';

		expect(await newest({ 'Dromos/Letters/2026-12-13.md': letter('2026-12-13', '2026-12-19'), [path]: letter('2026-12-20', '2026-12-26') }, { [path]: text('\nQuerido Nick:\n\n## El celular\n') })).toEqual({
			path,
			start: '2026-12-20',
			end: '2026-12-26',
			body: 'Querido Nick:\n\n## El celular',
		});
	});

	it('reads it in any folder, and never a note of another type in Dromos/Letters/', async () => {
		const notes = {
			'Elsewhere/a letter.md': letter('2026-12-13', '2026-12-19'),
			'Dromos/Letters/2026-12-20.md': { frontmatter: { start: '2026-12-20', end: '2026-12-26' } },
			'Dromos/Letters/2026-12-27.md': { frontmatter: { type: 'dromos-briefing', start: '2026-12-27' } },
			'Dromos/Letters/not cached yet.md': null,
		};

		expect(await newest(notes)).toMatchObject({ path: 'Elsewhere/a letter.md', start: '2026-12-13' });
	});

	it('counts a copy of a letter once, preferring the note named after its `start`', async () => {
		const notes = { 'Dromos/Letters/2026-12-20 (1).md': letter('2026-12-20', '2026-12-26'), 'Dromos/Letters/2026-12-20.md': letter('2026-12-20', '2026-12-26') };

		expect(await newest(notes)).toMatchObject({ path: 'Dromos/Letters/2026-12-20.md' });
	});

	it('skips a letter without a valid `start`, and counts seven days for one without a valid `end`', async () => {
		expect(await newest({ 'a.md': letter(undefined), 'b.md': letter('2026-02-30'), 'c.md': letter('Sunday') })).toBeNull();
		for (const end of [undefined, '2026-12-19', 'Saturday']) expect(await newest({ 'a.md': letter('2026-12-20', end) }), String(end)).toMatchObject({ start: '2026-12-20', end: '2026-12-26' });
	});

	it('has no letter when there is none, or while the newest has no text', async () => {
		expect(await newest({ 'Kairos/2026-12-20.md': { frontmatter: { type: 'kairos-day', date: '2026-12-20' } } })).toBeNull();
		expect(await newest({ 'a.md': letter('2026-12-20', '2026-12-26') }, { 'a.md': text('\n  \n') })).toBeNull();
	});

	it('reads only the text of the letter it gives, and writes nothing', async () => {
		const notes = { 'old.md': letter('2026-12-13', '2026-12-19'), 'new.md': letter('2026-12-20', '2026-12-26') };
		const app = fakeVaultApp(notes, { bodies: { 'new.md': text('Hola') } });
		const cachedRead = vi.spyOn(app.vault, 'cachedRead');
		const processFrontMatter = vi.spyOn(app.fileManager, 'processFrontMatter');

		await repositoryOver(app).newest();

		expect(cachedRead.mock.calls.map(([file]) => file.path)).toEqual(['new.md']);
		expect(processFrontMatter).not.toHaveBeenCalled();
		expect(app.savedFrontmatter('new.md')).toEqual(notes['new.md']?.frontmatter);
	});
});

describe('noteBody', () => {
	it('drops the frontmatter, with either line ending, and keeps a rule inside the text', () => {
		expect(noteBody('---\ntype: dromos-letter\n---\nHola\n\n---\n\nChao\n')).toBe('Hola\n\n---\n\nChao');
		expect(noteBody('---\r\ntype: dromos-letter\r\n---\r\nHola\r\n')).toBe('Hola');
		expect(noteBody('---\ntype: dromos-letter\n---')).toBe('');
	});

	it('gives a text without frontmatter as it is', () => {
		expect(noteBody('Hola\n\n---\n\nChao')).toBe('Hola\n\n---\n\nChao');
	});
});
