import { describe, expect, it } from 'vitest';
import { ChooseTitle } from '../../src/application/ChooseTitle';
import { GameServerError } from '../../src/ports';
import { aTitle, InMemoryTitleRepository } from '../fakes/InMemoryTitleRepository';
import { aServedGame, aServerCharacter, aServerState } from '../fakes/serverGame';

async function setup() {
	const titles = new InMemoryTitleRepository([aTitle('corredor', '2026-11-01', { title: 'Corredor' }), aTitle('primera-campana', '2027-06-02', { title: 'Constructor' })]);
	const served = aServedGame(aServerState({ character: aServerCharacter({ title: 'Corredor' }) }));
	await served.game.state();
	return { ...served, titles, choose: new ChooseTitle({ titles, server: served.server, game: served.game }) };
}

describe('ChooseTitle: the plaque shows a title Esdras granted (titles S2, S3, S5)', () => {
	it('tells the server a granted title, read from Titles.md as it is now, and knows the game with it', async () => {
		const { titles, server, game, choose } = await setup();

		expect(await choose.execute('Constructor')).toBe('saved');
		expect(server.told).toEqual([{ what: 'title', value: 'Constructor' }]);
		expect(titles.loads).toBe(1);
		expect(game.last()?.state.character.title).toBe('Constructor');
	});

	it('refuses anything Esdras did not grant, and tells nothing', async () => {
		const { server, choose } = await setup();

		for (const title of ['Maestro de la memoria', 'constructor', 'primera-campana', '']) expect(await choose.execute(title)).toBe('refused');
		expect(server.told).toEqual([]);
	});

	it('refuses a title whose row Titles.md no longer holds', async () => {
		const { titles, server, choose } = await setup();
		titles.titles = titles.titles.filter((title) => title.id !== 'primera-campana');

		expect(await choose.execute('Constructor')).toBe('refused');
		expect(server.told).toEqual([]);
	});

	it('tells nothing when Titles.md cannot be read: nothing can be checked', async () => {
		const { titles, server, choose } = await setup();
		titles.failWith = new Error('disk');

		expect(await choose.execute('Constructor')).toBe('failed');
		expect(server.told).toEqual([]);
	});

	it('answers failed when the server does not take it, and the title stays as it was', async () => {
		const { server, game, choose } = await setup();
		server.failure = new GameServerError('offline');

		expect(await choose.execute('Constructor')).toBe('failed');
		expect(game.last()?.state.character.title).toBe('Corredor');
	});

	it('is saved even when the game cannot be read again after it', async () => {
		const { server, choose } = await setup();
		const state = server.state.bind(server);
		server.state = () => Promise.reject(new GameServerError('offline'));

		expect(await choose.execute('Constructor')).toBe('saved');
		server.state = state;
	});
});
