import { DEFAULT_STALE_AFTER_DAYS } from '../domain';
import { DEFAULT_LANGUAGE, type Language } from '../i18n';

/** Plugin settings (S3). The token and the key live only in the plugin's `data.json` (ADR-007). */
export interface Settings {
	readonly habiticaUserId: string;
	readonly habiticaApiToken: string;
	/** Root of the user's own server, as typed (H3 S2). */
	readonly serverAddress: string;
	readonly serverUserId: string;
	readonly serverKey: string;
	/** Vault folder holding Dromos notes, without a trailing slash. */
	readonly vaultFolder: string;
	/** Days without a completed task before an active campaign counts as stale (S7). */
	readonly staleAfterDays: number;
	/** Language of the interface; English by default. */
	readonly language: Language;
	/** Reveals the Dromos view once Obsidian's layout is ready; off by default (opt-in). */
	readonly openOnStartup: boolean;
}

/** Values used for any setting that was never saved. */
export const DEFAULT_SETTINGS: Settings = {
	habiticaUserId: '',
	habiticaApiToken: '',
	serverAddress: '',
	serverUserId: '',
	serverKey: '',
	vaultFolder: 'Dromos',
	staleAfterDays: DEFAULT_STALE_AFTER_DAYS,
	language: DEFAULT_LANGUAGE,
	openOnStartup: false,
};

/** Persists settings. `load()` fills missing fields from `DEFAULT_SETTINGS`. */
export interface SettingsStore {
	load(): Promise<Settings>;
	save(settings: Settings): Promise<void>;
}
