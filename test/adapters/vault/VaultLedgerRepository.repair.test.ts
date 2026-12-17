import { describe, expect, it } from 'vitest';
import { formatLedgerRow, newLedgerNote, parseLedgerNote } from '../../../src/adapters/vault/ledgerNote';
import { VaultLedgerRepository } from '../../../src/adapters/vault/VaultLedgerRepository';
import { RepairLedger } from '../../../src/application/RepairLedger';
import { row } from '../../domain/ledger/ledgerFixtures';
import { fakeLedgerVault } from '../../fakes/fakeLedgerVault';

const F = 'Dromos/Ledger';
const A = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const B = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const C = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
const twinA = row({ habiticaId: A, date: '2026-12-09', kind: 'daily', skill: 'reposo', xp: 5 });
const twinB = row({ habiticaId: B, date: '2026-12-09', kind: 'daily', skill: 'reposo', xp: 5 });
const bad = (id: string) => `| 2026-12-099 | ${id} | T | daily | reposo | 5 | complete | 1 |`;
const note = (...rows: (string | typeof twinA)[]) => `${newLedgerNote('2026-12', '2026-12-01')}${rows.map((each) => (typeof each === 'string' ? each : formatLedgerRow(each))).join('\n')}\n`;

const repository = (vault: ReturnType<typeof fakeLedgerVault>) => new VaultLedgerRepository(vault.app as never, () => F, () => 'desktop-aaaa', () => '2026-12-17');
async function plan(vault: ReturnType<typeof fakeLedgerVault>) {
	const repair = new RepairLedger({ ledger: repository(vault) });
	return { repair, plan: await repair.plan() };
}

// perf-improvements S1, verifier probes kept as regression tests (synthetic ids).
describe('Repair the ledger, through the vault', () => {
	it('removes only the covered lines and leaves every other line, the prose and the other notes byte for byte', async () => {
		const covered = bad(A);
		const kept = [
			'| 2026-12-09 | nothing | here |',
			`| 2026-12-09 | ${A} | T | daily | reposo | ${C} | T | 5 | complete | 1 |`,
			`| ${A} | T | 5 |`,
			`| 2026-12-10 | ${A} | T | daily | reposo | 5 | complete |`,
		];
		const text = `${note(twinA, twinB, covered, ...kept)}\nProse stays | with a pipe?\n\n## Notes\nkeep me\n`;
		const path = `${F}/2026-12.desktop-aaaa.md`;
		const vault = fakeLedgerVault({ [path]: text, [`${F}/2026-12.phone-bbbb.md`]: note(twinB) });
		const { repair, plan: planned } = await plan(vault);

		expect(planned.removable.map((line) => line.text)).toEqual([covered]);
		expect(planned.kept.map((line) => line.text)).toEqual(kept);
		expect(await repair.apply(planned)).toBe(1);

		expect(vault.text(path)).toBe(text.replace(`${covered}\n`, ''));
		expect(vault.text(`${F}/2026-12.phone-bbbb.md`)).toBe(note(twinB));
	});

	it('finds the twin in another device note, removes the same broken text twice, and has nothing left on a second run', async () => {
		const vault = fakeLedgerVault({ [`${F}/2026-12.desktop-aaaa.md`]: note(bad(B), bad(B)), [`${F}/2026-12.phone-bbbb.md`]: note(twinB) });
		const { repair, plan: planned } = await plan(vault);

		expect(planned.removable).toHaveLength(2);
		expect(await repair.apply(planned)).toBe(2);
		expect((await plan(vault)).plan.removable).toEqual([]);
	});

	it('removes lines with CRLF endings, trailing spaces and a leading tab, and keeps the rest of the note readable', async () => {
		const path = `${F}/2026-12.desktop-aaaa.md`;
		const vault = fakeLedgerVault({ [path]: note(twinA, `${bad(A)}   `, `\t${bad(A)}`).replace(/\n/g, '\r\n') });
		const { repair, plan: planned } = await plan(vault);

		expect(planned.removable).toHaveLength(2);
		expect(await repair.apply(planned)).toBe(2);
		expect(vault.text(path)).toBe(note(twinA).replace(/\n/g, '\r\n'));
		expect(parseLedgerNote(vault.text(path) ?? '').rows).toHaveLength(1);
	});

	it('keeps a line fixed by hand between the plan and the confirm', async () => {
		const path = `${F}/2026-12.desktop-aaaa.md`;
		const vault = fakeLedgerVault({ [path]: note(twinA, bad(A)) });
		const { repair, plan: planned } = await plan(vault);

		await vault.app.vault.process({ path } as never, (text) => text.replace('2026-12-099', '2026-12-09'));

		expect(await repair.apply(planned)).toBe(0);
		expect(parseLedgerNote(vault.text(path) ?? '').rows).toHaveLength(2);
	});

	it('is not fooled by the frontmatter, the header, the separator, the prose or a readable row asked for as if unreadable', async () => {
		const path = `${F}/2026-12.md`;
		const text = `---\ntype: dromos-ledger\n---\n\nprose\n\n| date | habitica_id | task | kind | skill | xp | source | n |\n|---|---|---|---|---|---|---|---|\n${formatLedgerRow(twinA)}\n`;
		const vault = fakeLedgerVault({ [path]: text });
		const asked = ['---', 'prose', '| date | habitica_id | task | kind | skill | xp | source | n |', '|---|---|---|---|---|---|---|---|', formatLedgerRow(twinA)].map((each, index) => ({ path, line: index + 1, text: each }));

		expect(await repository(vault).removeUnreadable(asked)).toBe(0);
		expect(vault.text(path)).toBe(text);
	});

	it('ignores notes in a nested folder or another folder when it reads the ledger', async () => {
		const vault = fakeLedgerVault({ [`${F}/2026-12.md`]: note(twinA), [`${F}/sub/2026-12.md`]: note(twinB), 'Other/2026-12.md': note(row({ habiticaId: C })) });

		expect((await repository(vault).readAll()).rows.map((each) => each.habiticaId)).toEqual([A]);
	});
});
