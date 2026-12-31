import { describe, expect, it } from 'vitest';
import { appendLedgerRows, newLedgerNote, parseLedgerNote } from '../../../src/adapters/vault/ledgerNote';
import { newPurseNote, parsePurseNote } from '../../../src/adapters/vault/purseNote';
import { VaultGameCopy } from '../../../src/adapters/vault/VaultGameCopy';
import type { LedgerRow, PurseEntry } from '../../../src/domain';
import { row } from '../../domain/ledger/ledgerFixtures';
import { fakeLedgerVault } from '../../fakes/fakeLedgerVault';

const LEDGER = 'Dromos/Ledger';
const PURSE = 'Dromos/Purse.md';
const COPY = `${LEDGER}/2026-12.server.md`;

const noteWith = (month: string, rows: readonly LedgerRow[]) => appendLedgerRows(newLedgerNote(month, '2026-12-01'), rows);
const copyOf = (vault: ReturnType<typeof fakeLedgerVault>) => new VaultGameCopy(vault.app as unknown as ConstructorParameters<typeof VaultGameCopy>[0], () => LEDGER, () => PURSE, () => '2026-12-17');
const rowsIn = (vault: ReturnType<typeof fakeLedgerVault>, path: string) => parseLedgerNote(vault.text(path) ?? '').rows;

describe('VaultGameCopy: the ledger (H3 S14)', () => {
	it('makes one note a month, which says what it is, and never touches the ones of before', async () => {
		const [shared, phone] = [noteWith('2026-12', [row({ habiticaId: 'old' })]), noteWith('2026-12', [row({ habiticaId: 'phone' })])];
		const vault = fakeLedgerVault({ [`${LEDGER}/2026-12.md`]: shared, [`${LEDGER}/2026-12.phone-ab12.md`]: phone }, [LEDGER]);
		const [november, december] = [row({ habiticaId: 'a', date: '2026-11-30' }), row({ habiticaId: 'b', date: '2026-12-01' })];

		await copyOf(vault).addRows([november, december]);

		expect(vault.calls).toEqual([`create ${LEDGER}/2026-11.server.md`, `create ${COPY}`]);
		expect([rowsIn(vault, `${LEDGER}/2026-11.server.md`), rowsIn(vault, COPY)]).toEqual([[november], [december]]);
		expect(vault.text(COPY)).toContain('created: 2026-12-17\nmonth: 2026-12\n');
		expect(vault.text(COPY)).toContain('A copy of the game on your server');
		expect([vault.text(`${LEDGER}/2026-12.md`), vault.text(`${LEDGER}/2026-12.phone-ab12.md`)]).toEqual([shared, phone]);
	});

	it('adds only the rows its note lacks, and does not write when it lacks none', async () => {
		const first = row({ habiticaId: 'a', date: '2026-12-01' });
		const second = row({ habiticaId: 'a', date: '2026-12-02', source: 'revert', xp: -10 });
		const vault = fakeLedgerVault({}, [LEDGER]);
		const copy = copyOf(vault);
		await copy.addRows([first]);

		await copy.addRows([first, second]);
		await copy.addRows([first, second]);

		expect(vault.calls).toEqual([`create ${COPY}`, `process ${COPY}`]);
		expect(rowsIn(vault, COPY)).toEqual([first, second]);
	});

	it('keeps what somebody wrote in the note and a line it cannot read', async () => {
		const text = `${noteWith('2026-12', [row({ habiticaId: 'a' })])}| 2026-12-05 | id | broken |\n\nA line of mine.\n`;
		const vault = fakeLedgerVault({ [COPY]: text }, [LEDGER]);

		await copyOf(vault).addRows([row({ habiticaId: 'b', date: '2026-12-09' })]);

		expect(vault.text(COPY)).toContain('| 2026-12-05 | id | broken |\n');
		expect(vault.text(COPY)).toContain('\nA line of mine.\n');
		expect(rowsIn(vault, COPY).map(({ habiticaId }) => habiticaId)).toEqual(['a', 'b']);
	});

	it('makes the folder when there is none, and nothing without rows', async () => {
		const vault = fakeLedgerVault();
		await copyOf(vault).addRows([]);
		expect(vault.calls).toEqual([]);

		await copyOf(vault).addRows([row({ date: '2026-12-09' })]);
		expect(vault.calls).toEqual([`createFolder ${LEDGER}`, `create ${COPY}`]);
	});

	it('says the first month of the ledger of before, without counting its own notes', () => {
		const vault = fakeLedgerVault({ [`${LEDGER}/2026-10.server.md`]: '', [`${LEDGER}/2026-12.phone-ab12.md`]: '', [`${LEDGER}/2026-11.md`]: '', [`${LEDGER}/readme.md`]: '', 'Other/2026-01.md': '' });

		expect(copyOf(vault).firstLedgerMonth()).toBe('2026-11');
		expect(copyOf(fakeLedgerVault({ [`${LEDGER}/2026-10.server.md`]: '' })).firstLedgerMonth()).toBeNull();
	});
});

describe('VaultGameCopy: the purse (H3 S14)', () => {
	const anime: PurseEntry = { date: '2026-11-11', kind: 'purchase', what: '1 cap | anime', gold: -15, level: null, offer: null };
	const level3: PurseEntry = { date: '2026-11-24', kind: 'bonus', what: 'Level 3', gold: 30, level: 3, offer: null };
	const entriesIn = (vault: ReturnType<typeof fakeLedgerVault>) => parsePurseNote(vault.text(PURSE) ?? '').entries;

	it('keeps the rows there are, also the ones the server does not have, and adds what is new', async () => {
		const repeated = { ...level3, date: '2026-11-25' };
		const vault = fakeLedgerVault({}, ['Dromos']);
		await copyOf(vault).addEntries([anime, level3, repeated]);
		const before = vault.text(PURSE) ?? '';
		const offer: PurseEntry = { date: '2026-12-02', kind: 'purchase', what: 'Film', gold: -40, level: null, offer: 'film' };

		await copyOf(vault).addEntries([anime, level3, offer]);
		await copyOf(vault).addEntries([anime, level3, offer]);

		expect(vault.calls).toEqual([`create ${PURSE}`, `process ${PURSE}`]);
		expect(vault.text(PURSE)?.startsWith(before)).toBe(true);
		expect(entriesIn(vault)).toEqual([anime, level3, repeated, offer]);
	});

	it('writes twice what was bought twice the same day', async () => {
		const vault = fakeLedgerVault({ [PURSE]: newPurseNote('2026-11-11') });

		await copyOf(vault).addEntries([anime]);
		await copyOf(vault).addEntries([anime, anime]);

		expect(entriesIn(vault)).toEqual([anime, anime]);
	});

	it.each([
		['one more column', '| date | kind | what | gold | level | offer | note |', '| 2026-11-24 | bonus | Level 3 | 30 | 3 |  | mine |', '| 2026-11-11 | purchase | 1 cap \\| anime | -15 |  |  |  |'],
		['its columns in another order', '| kind | date | what | gold | offer | level |', '| bonus | 2026-11-24 | Level 3 | 30 |  | 3 |', '| purchase | 2026-11-11 | 1 cap \\| anime | -15 |  |  |'],
	])('writes in the table there is, with %s, and only once', async (_what, header, written, added) => {
		const text = `# Purse\n\n${header}\n${header.replace(/[^|]+/g, '---')}\n${written}\n`;
		const vault = fakeLedgerVault({ [PURSE]: text });

		for (let copy = 0; copy < 3; copy += 1) await copyOf(vault).addEntries([anime, level3]);

		expect(vault.text(PURSE)).toBe(`${text}${added}\n`);
	});

	it('counts the rows under a blank line that broke the table', async () => {
		const vault = fakeLedgerVault({}, ['Dromos']);
		await copyOf(vault).addEntries([anime, level3]);
		const broken = (vault.text(PURSE) ?? '').replace('| 2026-11-24', '\n| 2026-11-24');
		const again = fakeLedgerVault({ [PURSE]: broken });

		await copyOf(again).addEntries([anime, level3]);

		expect(again.text(PURSE)).toBe(broken);
	});

	it('does not write a row it could not read back: it would write it again each time', async () => {
		const vault = fakeLedgerVault({ [PURSE]: newPurseNote('2026-11-11') });
		await copyOf(vault).addEntries([{ ...anime, what: '  ' }]);
		await copyOf(vault).addRows([row({ habiticaId: ' ' })]);

		expect(vault.calls.filter((call) => call.startsWith('process'))).toEqual([]);
		expect(rowsIn(vault, `${LEDGER}/2026-11.server.md`)).toEqual([]);
	});

	it('makes no note without entries', async () => {
		const vault = fakeLedgerVault();
		await copyOf(vault).addEntries([]);
		expect(vault.calls).toEqual([]);
	});
});
