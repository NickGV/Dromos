import { SERVER_PERMISSIONS, type GameServer, type ServerKey } from '../../ports';
import { listFrom, recordFrom, textFrom } from './answers';
import type { ServerClient } from './ServerClient';

/** `GameServer` over the HTTP contract of `dromos-api`. */
export class DromosServer implements GameServer {
	constructor(private readonly client: ServerClient) {}

	whoAmI(): Promise<ServerKey> {
		return this.client.get('/me', (json) => {
			const key = recordFrom(recordFrom(json).key);
			const granted = listFrom(key.permissions, textFrom);
			return { name: textFrom(key.name), permissions: SERVER_PERMISSIONS.filter((permission) => granted.includes(permission)) };
		});
	}
}
