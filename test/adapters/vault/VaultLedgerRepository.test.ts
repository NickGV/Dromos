import { describe, expect, it } from 'vitest';
import { appendLedgerRows, formatLedgerRow, newLedgerNote } from '../../../src/adapters/vault/ledgerNote';
import { VaultLedgerRepository } from '../../../src/adapters/vault/VaultLedgerRepository';
import { foldLedger, nextRows, recentDeeds, rowsToAppend, standingCompletionDate, weeklyHistory, type LedgerRow } from '../../../src/domain';
import { row } from '../../domain/ledger/ledgerFixtures';
import { fakeLedgerVault } from '../../fakes/fakeLedgerVault';

const LEDGER = 'Dromos/Ledger';
const DEVICE = 'phone-ab12';

const noteWith = (month: string, rows: readonly LedgerRow[]) => appendLedgerRows(newLedgerNote(month, '2026-12-01'), rows);

function repository(vault: ReturnType<typeof fakeLedgerVault>, device: () => string = () => DEVICE) {
	return new VaultLedgerRepository(vault.app as unknown as ConstructorParameters<typeof VaultLedgerRepository>[0], () => LEDGER, device, () => '2026-12-17');
}

describe('VaultLedgerRepository, reading', () => {
	it('reads one shared note as before: its rows, and each unreadable line with its path and line', async () => {
		const text = `${noteWith('2026-11', [row({ date: '2026-11-03' })])}| 2026-11-05 | id | broken | todo | lector | ten | complete | 1 |\n`;
		const vault = fakeLedgerVault({ [`${LEDGER}/2026-11.md`]: text });

		const { rows, unreadable } = await repository(vault).readAll();

		expect(rows).toEqual([row({ date: '2026-11-03' })]);
		expect(unreadable).toEqual([{ path: `${LEDGER}/2026-11.md`, line: 12, text: '| 2026-11-05 | id | broken | todo | lector | ten | complete | 1 |' }]);
	});

	it('reads every note named YYYY-MM.md or YYYY-MM.<device>.md of the ledger folder, and nothing else', async () => {
		const at = (name: string, id: string) => [`${LEDGER}/${name}`, noteWith(name.slice(0, 7), [row({ habiticaId: id })])] as const;
		const vault = fakeLedgerVault(
			Object.fromEntries([at('2026-12.md', 'shared'), at('2026-12.phone-ab12.md', 'phone'), at('2026-12.md.bak', 'bak'), at('readme.md', 'readme'), ['Other/2026-12.md', noteWith('2026-12', [row({ habiticaId: 'elsewhere' })])]]),
		);

		const { rows } = await repository(vault).readAll();

		expect(rows.map((each) => each.habiticaId)).toEqual(['shared', 'phone']);
	});

	it('orders the notes by month, the shared note before the devices of its month, then by device name, whatever order Obsidian lists them', async () => {
		const names = ['2026-12.tablet-zzzz.md', '2027-01.md', '2026-12.phone-bbbb.md', '2026-12.md', '2026-11.md', '2026-12.desktop-aaaa.md'];
		const build = (order: readonly string[]) => fakeLedgerVault(Object.fromEntries(order.map((name) => [`${LEDGER}/${name}`, noteWith(name.slice(0, 7), [row({ habiticaId: name })])])));
		const expected = ['2026-11.md', '2026-12.md', '2026-12.desktop-aaaa.md', '2026-12.phone-bbbb.md', '2026-12.tablet-zzzz.md', '2027-01.md'];

		for (const order of [names, [...names].reverse(), [names[3]!, names[5]!, names[0]!, names[4]!, names[1]!, names[2]!]]) {
			expect((await repository(build(order)).readAll()).rows.map((each) => each.habiticaId)).toEqual(expected);
		}
	});

	it('lists the unreadable lines of a device note with its own path', async () => {
		const path = `${LEDGER}/2026-12.phone-ab12.md`;
		const vault = fakeLedgerVault({ [path]: `${newLedgerNote('2026-12', '2026-12-01')}| 2026-12-099 | id | Rutina | daily |  | 5 | complete | 1 |\n` });

		expect((await repository(vault).readAll()).unreadable).toEqual([{ path, line: 11, text: '| 2026-12-099 | id | Rutina | daily |  | 5 | complete | 1 |' }]);
	});
});

// The ledger of one note holding the rows in the order the repository merges them is what every consumer reads.
describe('VaultLedgerRepository, the merged order keeps what one note would give', () => {
	const T = 'todo-1';
	const D = 'daily-1';
	const complete1 = row({ habiticaId: T, date: '2026-12-01', n: 1 });
	// Written on the desktop: the uncheck of the to-do, and a daily.
	const revert1 = row({ habiticaId: T, date: '2026-12-02', xp: -10, source: 'revert', n: 1 });
	const daily = row({ habiticaId: D, kind: 'daily', skill: null, xp: 5, date: '2026-12-02', n: 1 });
	// Written on the phone: the same completion dated a day later (it synced late), and a new completion.
	const lateComplete1 = row({ habiticaId: T, date: '2026-12-03', n: 1 });
	const complete2 = row({ habiticaId: T, date: '2026-12-04', n: 2 });

	const split = () =>
		fakeLedgerVault({
			[`${LEDGER}/2026-12.phone-bbbb.md`]: noteWith('2026-12', [lateComplete1, complete2]),
			[`${LEDGER}/2026-12.md`]: noteWith('2026-12', [complete1]),
			[`${LEDGER}/2026-12.desktop-aaaa.md`]: noteWith('2026-12', [revert1, daily]),
		});
	const oneNote = () => fakeLedgerVault({ [`${LEDGER}/2026-12.md`]: noteWith('2026-12', [complete1, revert1, daily, lateComplete1, complete2]) });

	const skills = [{ id: 'lector', stat: 'inteligencia' as const, unlockedOn: '2026-11-01' }];
	const observation = (completed: boolean) => ({ habiticaId: T, title: 'Read', kind: 'todo' as const, priority: 1, skills: ['lector'], completed, date: '2026-12-05' });

	async function results(vault: ReturnType<typeof fakeLedgerVault>) {
		const { rows } = await repository(vault).readAll();
		return {
			rows,
			fold: foldLedger(rows, skills),
			deeds: recentDeeds(rows, 50),
			weeks: weeklyHistory(rows, skills, '2026-12-05'),
			standing: standingCompletionDate(rows, T),
			uncheck: nextRows(rows, observation(false)),
			check: nextRows(rows, observation(true)),
			sync: rowsToAppend(rows, [observation(true)], '2026-11-01'),
		};
	}

	it('reads the rows of the shared note first, then each device in name order', async () => {
		expect((await results(split())).rows).toEqual([complete1, revert1, daily, lateComplete1, complete2]);
	});

	it('gives the same totals, deeds, weeks, standing day and rows to append as one note holding those rows', async () => {
		expect(await results(split())).toEqual(await results(oneNote()));
	});

	it('sees a completion on one device and its revert on another: the to-do stands only through its second completion', async () => {
		const merged = await results(split());

		expect(merged.standing).toBe('2026-12-04');
		expect(merged.uncheck.map((each) => each.source)).toEqual(['revert']);
		expect(merged.uncheck[0]).toMatchObject({ n: 2, date: '2026-12-05', xp: -10 });
		expect(merged.check).toEqual([]);
		expect(merged.sync).toEqual([]);
	});

	it('counts the late copy of a completion once, and keeps the copy of the note read first (the date of the shared note)', async () => {
		const { fold, deeds } = await results(split());

		expect(fold.characterXp).toBe(10 - 10 + 5 + 10);
		expect(deeds.find((deed) => deed.source === 'complete' && deed.habiticaId === T && deed.xp === 10 && deed.date !== '2026-12-04')?.date).toBe('2026-12-01');
	});
});

describe('VaultLedgerRepository, appending', () => {
	it('writes only to the note of this device and month, creating the folder and the note on the first row', async () => {
		const vault = fakeLedgerVault();

		await repository(vault).append([row({ date: '2026-12-09' })]);

		expect(vault.calls).toEqual([`createFolder ${LEDGER}`, `create ${LEDGER}/2026-12.${DEVICE}.md`]);
		expect(vault.text(`${LEDGER}/2026-12.${DEVICE}.md`)).toBe(`${newLedgerNote('2026-12', '2026-12-17')}${formatLedgerRow(row({ date: '2026-12-09' }))}\n`);
	});

	it('never writes the old shared note, and adds to the note of this device when it exists', async () => {
		const shared = noteWith('2026-12', [row({ habiticaId: 'old' })]);
		const vault = fakeLedgerVault({ [`${LEDGER}/2026-12.md`]: shared, [`${LEDGER}/2026-12.${DEVICE}.md`]: noteWith('2026-12', [row({ habiticaId: 'mine' })]) }, [LEDGER]);

		await repository(vault).append([row({ habiticaId: 'new', date: '2026-12-09' })]);

		expect(vault.calls).toEqual([`process ${LEDGER}/2026-12.${DEVICE}.md`]);
		expect(vault.text(`${LEDGER}/2026-12.md`)).toBe(shared);
		expect((await repository(vault).readAll()).rows.map((each) => each.habiticaId)).toEqual(['old', 'mine', 'new']);
	});

	it("does not write another device's note", async () => {
		const other = noteWith('2026-12', [row({ habiticaId: 'theirs' })]);
		const vault = fakeLedgerVault({ [`${LEDGER}/2026-12.tablet-zzzz.md`]: other }, [LEDGER]);

		await repository(vault).append([row({ date: '2026-12-09' })]);

		expect(vault.text(`${LEDGER}/2026-12.tablet-zzzz.md`)).toBe(other);
		expect(vault.calls).toEqual([`create ${LEDGER}/2026-12.${DEVICE}.md`]);
	});

	it('groups the rows by the month of their date, one device note per month', async () => {
		const vault = fakeLedgerVault({}, [LEDGER]);

		await repository(vault).append([row({ habiticaId: 'a', date: '2026-11-30' }), row({ habiticaId: 'b', date: '2026-12-01' }), row({ habiticaId: 'c', date: '2026-11-30', n: 2 })]);

		expect(vault.calls).toEqual([`create ${LEDGER}/2026-11.${DEVICE}.md`, `create ${LEDGER}/2026-12.${DEVICE}.md`]);
		expect((await repository(vault).readAll()).rows.map((each) => each.habiticaId)).toEqual(['a', 'c', 'b']);
	});

	it('drops the exact repeats of the note it writes, keeping the first copy', async () => {
		const first = row({ date: '2026-12-09' });
		const vault = fakeLedgerVault({ [`${LEDGER}/2026-12.${DEVICE}.md`]: noteWith('2026-12', [first]) }, [LEDGER]);

		await repository(vault).append([first, row({ habiticaId: 'other', date: '2026-12-09' })]);

		expect((await repository(vault).readAll()).rows).toEqual([first, row({ habiticaId: 'other', date: '2026-12-09' })]);
	});

	it('asks for the device name only when it writes, and once per write', async () => {
		const names: string[] = [];
		const vault = fakeLedgerVault({}, [LEDGER]);
		const ledger = repository(vault, () => {
			names.push('asked');
			return DEVICE;
		});

		await ledger.append([]);
		expect(names).toEqual([]);

		await ledger.append([row({ date: '2026-12-09' })]);
		expect(names).toEqual(['asked']);
	});

	it('runs appends one after another, so two at once create a note once', async () => {
		const vault = fakeLedgerVault({}, [LEDGER]);
		const ledger = repository(vault);

		await Promise.all([ledger.append([row({ habiticaId: 'a', date: '2026-12-09' })]), ledger.append([row({ habiticaId: 'b', date: '2026-12-09' })])]);

		expect(vault.calls).toEqual([`create ${LEDGER}/2026-12.${DEVICE}.md`, `process ${LEDGER}/2026-12.${DEVICE}.md`]);
		expect((await ledger.readAll()).rows.map((each) => each.habiticaId)).toEqual(['a', 'b']);
	});
});

describe('VaultLedgerRepository, removing unreadable lines', () => {
	const A = '3f2a1c8e-0000-4000-8000-00000000000a';
	const bad = `| 2026-12-099 | ${A} | Rutina | daily | reposo | 5 | complete | 1 |`;
	const keep = '| 2026-12-09 | nope | by hand | todo |  | ten | complete | 1 |';
	const path = `${LEDGER}/2026-12.phone-ab12.md`;
	const otherPath = `${LEDGER}/2026-12.desktop-aaaa.md`;
	const twin = row({ habiticaId: A, kind: 'daily', skill: 'reposo', xp: 5, date: '2026-12-09' });
	const text = `${newLedgerNote('2026-12', '2026-12-01')}${formatLedgerRow(twin)}\n${bad}\n${keep}\nSome prose after the table.\n`;
	const asked = [{ path, line: 12, text: bad }];

	it('removes exactly the lines asked for, and leaves every readable row, the frontmatter, the prose and the other unreadable lines', async () => {
		const vault = fakeLedgerVault({ [path]: text }, [LEDGER]);

		const removed = await repository(vault).removeUnreadable(asked);

		expect(removed).toBe(1);
		expect(vault.text(path)).toBe(text.replace(`${bad}\n`, ''));
		expect(vault.calls).toEqual([`process ${path}`]);
	});

	it('removes a line by its text, not its number, so a note edited since the plan loses nothing else', async () => {
		const edited = `Prose added on top.\n${text}`;
		const vault = fakeLedgerVault({ [path]: edited }, [LEDGER]);

		await repository(vault).removeUnreadable(asked);

		expect(vault.text(path)).toBe(edited.replace(`${bad}\n`, ''));
	});

	it('never removes a line that now reads as a row', async () => {
		const fixed = text.replace(bad, formatLedgerRow(row({ habiticaId: A, kind: 'daily', date: '2026-12-10' })));
		const vault = fakeLedgerVault({ [path]: fixed }, [LEDGER]);

		const removed = await repository(vault).removeUnreadable(asked);

		expect(removed).toBe(0);
		expect(vault.text(path)).toBe(fixed);
	});

	it('re-plans inside the write: a line whose twin is gone by the confirm stays', async () => {
		const vault = fakeLedgerVault({ [path]: `${newLedgerNote('2026-12', '2026-12-01')}${bad}\n`, [otherPath]: noteWith('2026-12', [twin]) }, [LEDGER]);
		const ledger = repository(vault);
		const plan = (await ledger.readAll()).unreadable;
		expect(plan).toEqual([{ path, line: 11, text: bad }]);

		await vault.app.vault.process({ path: otherPath } as never, () => newLedgerNote('2026-12', '2026-12-01'));
		const removed = await ledger.removeUnreadable(plan);

		expect(removed).toBe(0);
		expect(vault.text(path)).toContain(bad);
	});

	it('still removes the line when its twin sits in another note that is still there', async () => {
		const vault = fakeLedgerVault({ [path]: `${newLedgerNote('2026-12', '2026-12-01')}${bad}\n`, [otherPath]: noteWith('2026-12', [twin]) }, [LEDGER]);

		const removed = await repository(vault).removeUnreadable([{ path, line: 11, text: bad }]);

		expect(removed).toBe(1);
		expect(vault.text(path)).toBe(newLedgerNote('2026-12', '2026-12-01'));
	});

	it('removes only the lines of the confirmed plan, not another line the fresh plan would also allow', async () => {
		const other = `| 2026-12-099 | ${A} | Otra rutina | daily | reposo | 5 | complete | 1 |`;
		const vault = fakeLedgerVault({ [path]: `${text}${other}\n` }, [LEDGER]);

		await repository(vault).removeUnreadable(asked);

		expect(vault.text(path)).toContain(other);
		expect(vault.text(path)).not.toContain(`${bad}\n`);
	});

	it('does not write a note that is not a ledger note', async () => {
		const vault = fakeLedgerVault({ 'Dromos/Character.md': bad, [path]: text }, [LEDGER]);

		const removed = await repository(vault).removeUnreadable([{ path: 'Dromos/Character.md', line: 1, text: bad }]);

		expect(removed).toBe(0);
		expect(vault.calls).toEqual([]);
	});
});
