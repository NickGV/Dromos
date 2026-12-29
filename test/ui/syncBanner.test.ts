import { describe, expect, it } from 'vitest';
import type { QuestSnapshot, SyncStatus } from '../../src/application';
import { createTranslator } from '../../src/i18n';
import { agoText, minutesSince, syncBannerView } from '../../src/ui/presenters/syncBanner';
import { aQuest } from '../fakes/quests';

const NOW = new Date('2026-10-30T14:00:00Z');
const minutesAgo = (minutes: number): Date => new Date(NOW.getTime() - minutes * 60_000);
const STALE_NOTE = 'Se muestra el último estado recibido';

/** A snapshot with the given status; `syncedMinutesAgo` adds a list synced that long ago. */
function snapshot(status: SyncStatus, syncedMinutesAgo: number | null = null): QuestSnapshot {
	if (syncedMinutesAgo === null) return { quests: null, yesterday: [], habits: [], waiting: 0, lastSyncedAt: null, status };
	return { quests: [aQuest('d1')], yesterday: [], habits: [], waiting: 0, lastSyncedAt: minutesAgo(syncedMinutesAgo), status };
}

const t = createTranslator('es');

describe('minutesSince', () => {
	it('counts whole minutes, rounding down', () => {
		expect(minutesSince(minutesAgo(5), NOW)).toBe(5);
		expect(minutesSince(minutesAgo(59.9), NOW)).toBe(59);
		expect(minutesSince(minutesAgo(0.5), NOW)).toBe(0);
	});

	it('never goes below zero when the sync time is ahead of the clock', () => {
		expect(minutesSince(new Date(NOW.getTime() + 90_000), NOW)).toBe(0);
	});
});

describe('agoText', () => {
	it('says "menos de 1 min" under one minute and "N min" up to an hour', () => {
		expect(agoText(0, t)).toBe('hace menos de 1 min');
		expect(agoText(1, t)).toBe('hace 1 min');
		expect(agoText(59, t)).toBe('hace 59 min');
	});

	it('says hours from one hour and days from one day, rounding down', () => {
		expect(agoText(60, t)).toBe('hace 1 h');
		expect(agoText(185, t)).toBe('hace 3 h');
		expect(agoText(24 * 60 - 1, t)).toBe('hace 23 h');
		expect(agoText(24 * 60, t)).toBe('hace 1 día');
		expect(agoText(3 * 24 * 60 + 5, t)).toBe('hace 3 días');
	});
});

describe('the announcement of the banner', () => {
	it('names a finished sync without the time, so it stays the same while the minutes go by', () => {
		const atFive = syncBannerView(snapshot({ kind: 'synced' }, 5), NOW, t);
		const atSix = syncBannerView(snapshot({ kind: 'synced' }, 6), NOW, t);
		expect(atFive.message).toBe('Sincronizado hace 5 min');
		expect(atFive.announcement).toBe('Misiones sincronizadas');
		expect(atSix.announcement).toBe('Misiones sincronizadas');
	});

	it('is the status for every other one, without a time', () => {
		const statuses: SyncStatus[] = [{ kind: 'idle' }, { kind: 'syncing' }, { kind: 'not-configured' }, { kind: 'offline' }, { kind: 'unauthorized' }, { kind: 'rate-limited', retryAfterSeconds: 30 }, { kind: 'error' }];
		for (const status of statuses) {
			const view = syncBannerView(snapshot(status, 12), NOW, t);
			expect(view.announcement).toBe(syncBannerView(snapshot(status), NOW, t).message);
		}
	});
});

describe('the prominence of the banner', () => {
	it('is quiet while nothing needs the user', () => {
		for (const status of [{ kind: 'idle' }, { kind: 'syncing' }, { kind: 'synced' }] as SyncStatus[]) {
			expect(syncBannerView(snapshot(status, 3), NOW, t).prominent).toBe(false);
		}
	});

	it('is prominent when the server could not be reached or is not set', () => {
		const statuses: SyncStatus[] = [{ kind: 'not-configured' }, { kind: 'offline' }, { kind: 'unauthorized' }, { kind: 'rate-limited', retryAfterSeconds: 30 }, { kind: 'error' }];
		for (const status of statuses) {
			expect(syncBannerView(snapshot(status, 3), NOW, t).prominent).toBe(true);
		}
	});
});

describe('syncBannerView', () => {
	it('shows "Sincronizado hace N min" after a sync', () => {
		expect(syncBannerView(snapshot({ kind: 'synced' }, 5), NOW, t)).toEqual({
			tone: 'success',
			message: 'Sincronizado hace 5 min',
			announcement: 'Misiones sincronizadas',
			prominent: false,
			detail: null,
		});
	});

	it('says "menos de 1 min" right after a sync', () => {
		expect(syncBannerView(snapshot({ kind: 'synced' }, 0.5), NOW, t).message).toBe('Sincronizado hace menos de 1 min');
	});

	it('says how old the state shown is while a sync runs, only when it is not of just now', () => {
		const syncing = { tone: 'neutral', message: 'Sincronizando…', announcement: 'Sincronizando…', prominent: false, detail: null };

		expect(syncBannerView(snapshot({ kind: 'syncing' }), NOW, t)).toEqual(syncing);
		expect(syncBannerView(snapshot({ kind: 'syncing' }, 0.5), NOW, t)).toEqual(syncing);
		expect(syncBannerView(snapshot({ kind: 'syncing' }, 180), NOW, t)).toEqual({ ...syncing, message: 'Sincronizando… Último estado: hace 3 h' });
	});

	it('shows "Sin conexión" with no detail when nothing was ever received', () => {
		expect(syncBannerView(snapshot({ kind: 'offline' }), NOW, t)).toEqual({
			tone: 'warning',
			message: 'Sin conexión',
			announcement: 'Sin conexión',
			prominent: true,
			detail: null,
		});
	});

	it('says how old the state shown is when offline', () => {
		expect(syncBannerView(snapshot({ kind: 'offline' }, 12), NOW, t)).toEqual({
			tone: 'warning',
			message: 'Sin conexión',
			announcement: 'Sin conexión',
			prominent: true,
			detail: `${STALE_NOTE} (hace 12 min).`,
		});
	});

	it('shows that the server did not let it in, with a hint to check the settings', () => {
		expect(syncBannerView(snapshot({ kind: 'unauthorized' }), NOW, t)).toEqual({
			tone: 'error',
			message: 'El servidor no dejó entrar a Dromos',
			announcement: 'El servidor no dejó entrar a Dromos',
			prominent: true,
			detail: 'Revisa la dirección, el ID de usuario y la clave en los ajustes de Dromos.',
		});
	});

	it('adds the stale-list note after the hint when a failed sync keeps an older list', () => {
		expect(syncBannerView(snapshot({ kind: 'unauthorized' }, 2), NOW, t).detail).toBe(
			`Revisa la dirección, el ID de usuario y la clave en los ajustes de Dromos. ${STALE_NOTE} (hace 2 min).`,
		);
	});

	it('asks for the server when they are not configured', () => {
		expect(syncBannerView(snapshot({ kind: 'not-configured' }), NOW, t)).toEqual({
			tone: 'neutral',
			message: 'Conecta tu servidor',
			announcement: 'Conecta tu servidor',
			prominent: true,
			detail: 'Escribe su dirección, tu ID de usuario y tu clave en los ajustes de Dromos.',
		});
	});

	it('asks to wait the seconds the server sent when rate limited', () => {
		expect(syncBannerView(snapshot({ kind: 'rate-limited', retryAfterSeconds: 42 }), NOW, t)).toEqual({
			tone: 'warning',
			message: 'Demasiadas solicitudes al servidor',
			announcement: 'Demasiadas solicitudes al servidor',
			prominent: true,
			detail: 'Espera 42 segundos antes de volver a sincronizar.',
		});
		expect(syncBannerView(snapshot({ kind: 'rate-limited', retryAfterSeconds: 1 }), NOW, t).detail).toBe(
			'Espera 1 segundo antes de volver a sincronizar.',
		);
	});

	it('asks to wait a moment when the server sent no delay', () => {
		expect(syncBannerView(snapshot({ kind: 'rate-limited', retryAfterSeconds: null }), NOW, t).detail).toBe(
			'Espera un momento antes de volver a sincronizar.',
		);
	});

	it('shows "No se pudo sincronizar con el servidor" for any other failure', () => {
		expect(syncBannerView(snapshot({ kind: 'error' }), NOW, t)).toEqual({
			tone: 'error',
			message: 'No se pudo sincronizar con el servidor',
			announcement: 'No se pudo sincronizar con el servidor',
			prominent: true,
			detail: 'Inténtalo de nuevo en unos minutos.',
		});
		expect(syncBannerView(snapshot({ kind: 'error' }, 7), NOW, t).detail).toBe(
			`Inténtalo de nuevo en unos minutos. ${STALE_NOTE} (hace 7 min).`,
		);
	});

	it('shows a neutral message before the first sync', () => {
		expect(syncBannerView(snapshot({ kind: 'idle' }), NOW, t)).toEqual({
			tone: 'neutral',
			message: 'Sin sincronizar todavía',
			announcement: 'Sin sincronizar todavía',
			prominent: false,
			detail: null,
		});
	});
});
