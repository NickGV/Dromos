import type { ServerCheck } from '../../application';
import type { Translator } from '../../i18n';
import type { GameServerError, GameServerFailure, ServerPermission } from '../../ports';
import { waitText } from './syncBanner';

/** What Dromos needs from its key; `admin` is for the keys themselves, which it never touches. */
const NEEDED = ['read', 'play', 'edit'] as const satisfies readonly ServerPermission[];

/** The line under the button that checks the connection. */
export function serverCheckText(check: ServerCheck, t: Translator): string {
	switch (check.kind) {
		case 'not-configured':
			return t('server.check.notConfigured');
		case 'failed':
			return serverFailureText({ kind: check.failure, retryAfterSeconds: check.retryAfterSeconds }, t);
		case 'connected': {
			const { name, permissions } = check.key;
			const missing = NEEDED.filter((permission) => !permissions.includes(permission));
			if (missing.length === 0) return t('server.check.connected', { name });
			return t('server.check.limited', { name, missing: missing.map((permission) => t(`server.permission.${permission}`)).join(', ') });
		}
	}
}

const FAILURE_KEYS = {
	'bad-address': 'server.failure.badAddress',
	offline: 'server.failure.offline',
	unauthorized: 'server.failure.unauthorized',
	forbidden: 'server.failure.forbidden',
	'rate-limited': 'server.failure.rateLimited',
	'not-found': 'server.failure.notFound',
	conflict: 'server.failure.conflict',
	'not-valid': 'server.failure.notValid',
	unavailable: 'server.failure.unavailable',
	unexpected: 'server.failure.unexpected',
} as const satisfies Readonly<Record<GameServerFailure, string>>;

/** Why the server did not do what was asked, in the same words on every screen. */
export function serverFailureText({ kind, retryAfterSeconds }: Pick<GameServerError, 'kind' | 'retryAfterSeconds'>, t: Translator): string {
	return t(FAILURE_KEYS[kind], { wait: waitText(retryAfterSeconds, t) });
}
