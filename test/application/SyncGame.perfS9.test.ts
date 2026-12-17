import process from 'node:process';
import { setTimeout as wait } from 'node:timers/promises';
import { describe, expect, it, vi } from 'vitest';
import { GameState } from '../../src/application/GameState';
import { SyncGame } from '../../src/application/SyncGame';
import type { Character, Skill } from '../../src/domain';
import type { CharacterLoadResult, GameTaskSource, ObservedTask } from '../../src/ports';
import { TaskSourceError } from '../../src/ports/TaskSourceError';
import { skill } from '../domain/skill/skillFixtures';
import { FixedClock } from '../fakes/FixedClock';
import { InMemoryCampaignRepository } from '../fakes/InMemoryCampaignRepository';
import { InMemoryGameStateRepository } from '../fakes/InMemoryGameStateRepository';
import { InMemoryLedgerRepository } from '../fakes/InMemoryLedgerRepository';
import { InMemoryRulesRepository } from '../fakes/InMemoryRulesRepository';
import { InMemorySkillRepository } from '../fakes/InMemorySkillRepository';

const TODAY = '2026-11-03';
const NICO: Character = { name: 'Nico', title: '', level: 1, totalXp: 0, xpIntoLevel: 0, xpToNext: 100, stats: { fuerza: 0, vitalidad: 0, inteligencia: 0, sabiduria: 0, espiritu: 0, disciplina: 0 }, gameStart: null };
const lector = (): Skill => skill({ id: 'lector', name: 'Lector', stat: 'inteligencia', habiticaTag: 'skill/lector', requirements: [{ kind: 'quests', count: 2 }] });
const todo = (id: string): ObservedTask => ({ habiticaId: id, title: `Task ${id}`, kind: 'todo', priority: 1, skills: ['lector'], completed: true, date: TODAY, streak: null });

const deferred = <T,>() => {
	let resolve!: (v: T) => void;
	let reject!: (e: unknown) => void;
	const promise = new Promise<T>((res, rej) => ((resolve = res), (reject = rej)));
	return { promise, resolve, reject };
};

function build(character: CharacterLoadResult = { kind: 'found', character: NICO }, credentials = true) {
	const skills = new InMemorySkillRepository([lector()]);
	const ledger = new InMemoryLedgerRepository([], []);
	const characters = new InMemoryGameStateRepository(character);
	const fetches: ReturnType<typeof deferred<ObservedTask[]>>[] = [];
	const source: GameTaskSource = { fetchObservations: () => { const d = deferred<ObservedTask[]>(); fetches.push(d); return d.promise; } };
	const sync = new SyncGame({ skills, ledger, characters, campaigns: new InMemoryCampaignRepository([], []), rules: new InMemoryRulesRepository(undefined), source, clock: new FixedClock(new Date('2026-11-03T15:00:00.000Z'), TODAY), state: new GameState(), hasCredentials: () => credentials });
	return { skills, ledger, characters, fetches, sync };
}

const tick = () => wait(0);

/** Regression tests from the independent verifier of perf-improvements S9: the game's Habitica read runs alongside the vault reads. */
describe('SyncGame: the Habitica read alongside the vault (perf S9)', () => {
	it('no Character.md: sends nothing', async () => {
		const { sync, fetches } = build({ kind: 'missing', path: 'Dromos/Character.md' });
		expect((await sync.execute()).status).toEqual({ kind: 'no-character' });
		expect(fetches).toHaveLength(0);
	});

	it('no credentials: sends nothing and does not even read Character.md', async () => {
		const { sync, fetches, characters } = build(undefined, false);
		expect((await sync.execute()).status).toEqual({ kind: 'not-configured' });
		expect(fetches).toHaveLength(0);
		expect(characters.loads).toBe(0);
	});

	it('Character.md read rejects: error, sends nothing', async () => {
		const { sync, fetches, characters } = build();
		vi.spyOn(characters, 'loadCharacter').mockRejectedValue(new Error('io'));
		expect((await sync.execute()).status).toEqual({ kind: 'error' });
		expect(fetches).toHaveLength(0);
	});

	it('vault fails first, Habitica fails LATER: error, nothing written, no unhandled rejection', async () => {
		const unhandled: unknown[] = [];
		const onUnhandled = (reason: unknown) => unhandled.push(reason);
		process.on('unhandledRejection', onUnhandled);
		try {
			const { sync, skills, ledger, characters, fetches } = build();
			skills.failWith = new Error('disk');
			const snapshot = await sync.execute();
			expect(snapshot.status).toEqual({ kind: 'error' });
			expect(fetches).toHaveLength(1);
			fetches[0]!.reject(new TaskSourceError('Unauthorized', null, 'no'));
			await tick();
			await tick();
			expect(unhandled).toEqual([]);
			expect(ledger.appended).toEqual([]);
			expect(characters.saved).toEqual([]);
		} finally {
			process.off('unhandledRejection', onUnhandled);
		}
	});

	it('Habitica fails EARLY while the vault is slow: the Habitica status wins once the vault settles, nothing is written', async () => {
		const unhandled: unknown[] = [];
		const onUnhandled = (reason: unknown) => unhandled.push(reason);
		process.on('unhandledRejection', onUnhandled);
		try {
			const { sync, skills, ledger, characters, fetches } = build();
			const gate = deferred<void>();
			const list = skills.list.bind(skills);
			vi.spyOn(skills, 'list').mockImplementation(async () => (await gate.promise, list()));
			const running = sync.execute();
			await tick();
			fetches[0]!.reject(new TaskSourceError('RateLimited', 30, 'slow down'));
			await tick();
			await tick();
			expect(unhandled).toEqual([]); // rejected while only the vault is pending
			gate.resolve();
			expect((await running).status).toEqual({ kind: 'rate-limited', retryAfterSeconds: 30 });
			expect(ledger.appended).toEqual([]);
			expect(characters.saved).toEqual([]);
		} finally {
			process.off('unhandledRejection', onUnhandled);
		}
	});

	it('the fetch answer arrives before or after the vault: same rows, same character', async () => {
		const outcome = async (fetchFirst: boolean) => {
			const { sync, skills, ledger, characters, fetches } = build();
			const gate = deferred<void>();
			const list = skills.list.bind(skills);
			vi.spyOn(skills, 'list').mockImplementation(async () => (await gate.promise, list()));
			const running = sync.execute();
			await tick();
			if (fetchFirst) { fetches[0]!.resolve([todo('a'), todo('b')]); await tick(); gate.resolve(); } else { gate.resolve(); await tick(); fetches[0]!.resolve([todo('a'), todo('b')]); }
			const snapshot = await running;
			return { status: snapshot.status, appended: ledger.appended, saved: characters.saved, events: snapshot.events, skills: snapshot.skills };
		};
		const a = await outcome(true);
		const b = await outcome(false);
		expect(a.appended.flat()).toHaveLength(2);
		expect(a).toEqual(b);
	});

	it('nothing is written before the Habitica answer, even when the vault finished long ago', async () => {
		const { sync, ledger, characters, fetches } = build();
		const running = sync.execute();
		await tick();
		await tick();
		expect(ledger.appended).toEqual([]);
		expect(characters.saved).toEqual([]);
		fetches[0]!.resolve([todo('a')]);
		await running;
		expect(ledger.appended.flat()).toHaveLength(1);
	});

	it('a sync after a failed one starts again and works (serialized runs, one read each)', async () => {
		const { sync, skills, ledger, fetches } = build();
		skills.failWith = new Error('disk');
		expect((await sync.execute()).status).toEqual({ kind: 'error' });
		skills.failWith = null;
		const second = sync.execute();
		await tick();
		expect(fetches).toHaveLength(2);
		fetches[1]!.resolve([todo('a')]);
		expect((await second).status.kind).toBe('synced');
		expect(ledger.appended.flat()).toHaveLength(1);
	});

	it('a rebuild queued behind a sync waits for it and starts no read', async () => {
		const { sync, fetches } = build();
		const running = sync.execute();
		const rebuilt = sync.rebuild();
		await tick();
		expect(fetches).toHaveLength(1);
		fetches[0]!.resolve([]);
		await running;
		expect((await rebuilt).kind).toBe('rebuilt');
		expect(fetches).toHaveLength(1);
	});
});
