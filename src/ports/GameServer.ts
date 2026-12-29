/** What a key can do: see everything, play (complete, score, buy), change what there is, manage the keys. */
export const SERVER_PERMISSIONS = ['read', 'play', 'edit', 'admin'] as const;
export type ServerPermission = (typeof SERVER_PERMISSIONS)[number];

/** The key Dromos sends, as the server knows it. */
export interface ServerKey {
	/** The name it was created with, such as the device it is for. Never the key itself. */
	readonly name: string;
	readonly permissions: readonly ServerPermission[];
}

/** The user's own game server (M14). Every method rejects only with a `GameServerError`. */
export interface GameServer {
	/** The key of the settings, when the server accepts it. */
	whoAmI(): Promise<ServerKey>;
}
