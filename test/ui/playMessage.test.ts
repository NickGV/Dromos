import { describe, expect, it } from 'vitest';
import type { PlayOutcome } from '../../src/application';
import { createTranslator } from '../../src/i18n';
import { playMessage } from '../../src/ui/presenters/playMessage';

const en = createTranslator('en');
const es = createTranslator('es');
const complete = { kind: 'complete', taskId: 'd1', day: '2026-11-10' } as const;
const undo = { ...complete, kind: 'undo' } as const;
const played = (overrides: Partial<Extract<PlayOutcome, { kind: 'played' }>> = {}): PlayOutcome => ({ kind: 'played', play: complete, title: 'Read', xp: 10, gold: 2, streak: 4, ...overrides });

describe('playMessage: what came of a play (H3 S12)', () => {
	it('says what a completion earned, and offers to take it back', () => {
		expect(playMessage(played(), en)).toEqual({ text: 'Read: done · +10 XP · +2 gold · streak of 4 days', undo: { label: 'Undo', ariaLabel: 'Undo: Read', play: undo } });
		expect(playMessage(played({ streak: 1 }), es)).toEqual({ text: 'Read: hecha · +10 XP · +2 de oro · racha de 1 día', undo: { label: 'Deshacer', ariaLabel: 'Deshacer: Read', play: undo } });
	});

	it('leaves out what did not move', () => {
		expect(playMessage(played({ xp: 0, gold: 0, streak: 0 }), en)?.text).toBe('Read: done');
	});

	it('says what an undo took back, with nothing more to offer', () => {
		expect(playMessage(played({ play: undo, xp: -10, gold: -2, streak: 3 }), en)).toEqual({ text: 'Read: taken back · −10 XP · −2 gold · streak of 3 days', undo: null });
	});

	it('says what a habit moved, which cannot be taken back', () => {
		const down = { kind: 'down', taskId: 'h1', day: '2026-11-10' } as const;
		expect(playMessage(played({ play: down, title: 'Phone', xp: 0, gold: -5, streak: 0 }), en)).toEqual({ text: 'Phone: noted · −5 gold', undo: null });
		expect(playMessage(played({ play: { ...down, kind: 'up' }, title: 'Water', xp: 0, gold: 1, streak: 0 }), es)).toEqual({ text: 'Water: anotado · +1 de oro', undo: null });
	});

	it('says nothing of a subtask ticked', () => {
		expect(playMessage(played({ play: { kind: 'tick', taskId: 'd1', itemId: 'a' }, xp: 0, gold: 0, streak: 0 }), en)).toBeNull();
	});

	it.each([
		[{ kind: 'refused', reason: 'gone' } as const, 'Read: it is not on your server any more', 'Read: ya no está en tu servidor'],
		[{ kind: 'refused', reason: 'day-closed' } as const, 'Read: that day cannot be changed any more', 'Read: ese día ya no se puede cambiar'],
		[{ kind: 'refused', reason: 'direction' } as const, 'Read: it is not scored that way any more', 'Read: ya no se puntúa en ese sentido'],
		[{ kind: 'failed', status: { kind: 'offline' } } as const, 'Read: your server did not answer, try again', 'Read: tu servidor no respondió, vuelve a intentarlo'],
		[{ kind: 'failed', status: { kind: 'unauthorized' } } as const, 'Read: the server refused it, check the key in the Dromos settings', 'Read: el servidor lo rechazó, revisa la clave en los ajustes de Dromos'],
		[{ kind: 'failed', status: { kind: 'rate-limited', retryAfterSeconds: 20 } } as const, 'Read: too many requests to the server, wait 20 seconds and try again', 'Read: demasiadas solicitudes al servidor, espera 20 segundos y vuelve a intentarlo'],
		[{ kind: 'failed', status: { kind: 'error' } } as const, 'Read: the server could not do it, try again', 'Read: el servidor no pudo hacerlo, vuelve a intentarlo'],
	])('says why it was not done: %o', (outcome, english, spanish) => {
		expect(playMessage({ ...outcome, play: complete, title: 'Read' }, en)).toEqual({ text: english, undo: null });
		expect(playMessage({ ...outcome, play: complete, title: 'Read' }, es)?.text).toBe(spanish);
	});
});
