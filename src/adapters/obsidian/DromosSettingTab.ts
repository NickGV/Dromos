import { PluginSettingTab, Setting, type App, type Plugin } from 'obsidian';
import { createTranslator, LANGUAGES, languageOrDefault } from '../../i18n';
import { DEFAULT_SETTINGS, type Settings, type SettingsStore } from '../../ports';

/** The switch of the copy in the vault (H3 S14). It is of this device, so it is not one of the {@link Settings}. */
export interface VaultCopySwitch {
	isOn(): boolean;
	/** What it does and how the last copy went. */
	describe(): string;
	/** Turns it on or off; answers why it could not, `null` when it did. */
	turn(on: boolean): Promise<string | null>;
}

/**
 * Settings tab (S3): the user's own server and its key, the Dromos vault folder, the stale threshold, opening
 * Dromos on startup and the interface language. Every change
 * is saved through the `SettingsStore` and then reported to `onChange`. The input of the
 * key is masked and its value is never logged.
 *
 * The lint warning `obsidianmd/settings-tab/prefer-setting-definitions` stays on purpose (issue #9):
 * `getSettingDefinitions()` arrived in Obsidian 1.13.0, and the installed typings are 1.12.3. With
 * `minAppVersion` at 1.7.2, `display()` would still be needed, so every setting would be written twice,
 * and the declarative field for a secret (`secret`) keeps it in `app.secretStorage`, while ADR-007 keeps it
 * in `data.json`. All it would give is Dromos's settings in Obsidian's settings search on 1.13 or later.
 */
export class DromosSettingTab extends PluginSettingTab {
	constructor(
		app: App,
		plugin: Plugin,
		private readonly store: SettingsStore,
		/** Called after each saved change (every keystroke) with the full new settings. */
		private readonly onChange: (settings: Settings) => void,
		/** Asks the server whether it accepts the saved settings, and answers with the text to show (H3 S2). */
		private readonly checkServer: () => Promise<string>,
		private readonly vaultCopy: VaultCopySwitch,
	) {
		super(app, plugin);
	}

	display(): void {
		void this.render();
	}

	private async render(): Promise<void> {
		let settings = await this.store.load();
		const update = async (patch: Partial<Settings>): Promise<void> => {
			settings = { ...settings, ...patch };
			await this.store.save(settings);
			this.onChange(settings);
		};

		const t = createTranslator(settings.language);
		const { containerEl } = this;
		containerEl.empty();

		let clearCheck = (): void => undefined;
		let showCopy = (): void => undefined;
		const updateServer = async (patch: Partial<Settings>): Promise<void> => {
			// The last answer was about other settings.
			clearCheck();
			await update(patch);
			// The copy is of one account.
			showCopy();
		};

		new Setting(containerEl)
			.setName(t('settings.server.name'))
			.setDesc(t('settings.server.desc'))
			.addText((text) => {
				plainCode(text.inputEl);
				text.inputEl.inputMode = 'url';
				text.setValue(settings.serverAddress).onChange((value) => void updateServer({ serverAddress: value }));
			});

		new Setting(containerEl)
			.setName(t('settings.serverUser.name'))
			.setDesc(t('settings.serverUser.desc'))
			.addText((text) => {
				plainCode(text.inputEl);
				text.setValue(settings.serverUserId).onChange((value) => void updateServer({ serverUserId: value }));
			});

		new Setting(containerEl)
			.setName(t('settings.serverKey.name'))
			.setDesc(t('settings.serverKey.desc'))
			.addText((text) => {
				text.inputEl.type = 'password';
				plainCode(text.inputEl);
				text.setValue(settings.serverKey).onChange((value) => void updateServer({ serverKey: value }));
			});

		const connection = new Setting(containerEl).setName(t('settings.serverCheck.name')).setDesc(t('settings.serverCheck.desc'));
		connection.descEl.setAttribute('aria-live', 'polite');
		let checks = 0;
		clearCheck = () => {
			checks += 1;
			connection.setDesc(t('settings.serverCheck.desc'));
		};
		connection.addButton((button) =>
			button.setButtonText(t('settings.serverCheck.button')).onClick(async () => {
				const check = (checks += 1);
				connection.setDesc(t('settings.serverCheck.checking'));
				const answer = await this.checkServer();
				if (check === checks) connection.setDesc(answer);
			}),
		);

		new Setting(containerEl)
			.setName(t('settings.folder.name'))
			.setDesc(t('settings.folder.desc'))
			.addText((text) =>
				text
					.setPlaceholder(DEFAULT_SETTINGS.vaultFolder)
					.setValue(settings.vaultFolder)
					// The copy is of one folder.
					.onChange((value) => void update({ vaultFolder: value }).then(() => showCopy())),
			);

		const copying = new Setting(containerEl).setName(t('settings.copy.name')).setDesc(this.vaultCopy.describe());
		copying.descEl.setAttribute('aria-live', 'polite');
		copying.addToggle((toggle) => {
			showCopy = () => {
				toggle.setValue(this.vaultCopy.isOn());
				copying.setDesc(this.vaultCopy.describe());
			};
			toggle.setValue(this.vaultCopy.isOn()).onChange(async (value) => {
				// The toggle put back where it was, not somebody's answer.
				if (value === this.vaultCopy.isOn()) return;
				toggle.setDisabled(true);
				if (value) copying.setDesc(t('settings.copy.copying'));
				const refusal = await this.vaultCopy.turn(value);
				toggle.setDisabled(false);
				showCopy();
				if (refusal !== null) copying.setDesc(refusal);
			});
		});

		new Setting(containerEl)
			.setName(t('settings.stale.name'))
			.setDesc(t('settings.stale.desc'))
			.addText((text) => {
				// A number pad on phones; the type stays text so a half-typed value can be ignored.
				text.inputEl.inputMode = 'numeric';
				text
					.setPlaceholder(String(DEFAULT_SETTINGS.staleAfterDays))
					.setValue(String(settings.staleAfterDays))
					.onChange((value) => {
						// Ignore half-typed or invalid values; the last valid one stays.
						const days = Number(value);
						if (Number.isInteger(days) && days > 0) void update({ staleAfterDays: days });
					});
			});

		new Setting(containerEl)
			.setName(t('settings.openOnStartup.name'))
			.setDesc(t('settings.openOnStartup.desc'))
			.addToggle((toggle) =>
				toggle.setValue(settings.openOnStartup).onChange((value) => void update({ openOnStartup: value })),
			);

		new Setting(containerEl)
			.setName(t('settings.language.name'))
			.setDesc(t('settings.language.desc'))
			.addDropdown((dropdown) => {
				for (const language of LANGUAGES) dropdown.addOption(language, t(`settings.language.${language}`));
				dropdown.setValue(settings.language).onChange((value) => {
					// Saved first, then the tab is drawn again so its own text switches too.
					void update({ language: languageOrDefault(value) }).then(() => this.display());
				});
			});
	}
}

/** An input that holds a code: no capital letter, spelling fix or autofill added by the device. */
function plainCode(input: HTMLInputElement): void {
	input.autocapitalize = 'off';
	input.spellcheck = false;
	input.autocomplete = 'off';
}
