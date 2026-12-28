import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Gtk from 'gi://Gtk';

import { readAppliedState } from '../apply/applied-state.ts';
import { applySettings, resetSettings } from '../apply/apply.ts';
import { isApplied } from '../apply/plan.ts';
import { readStockSettings } from '../apply/stock-settings.ts';
import { getErrorMessage } from '../lib/errors.ts';
import { readSessionSettings } from '../settings/session-settings.ts';
import { SettingsStore } from '../settings/settings-store.ts';
import { defaultSettingsPath, loadSettings, saveSettings, type Settings } from '../settings/settings.ts';

import type { PageContext } from './context.ts';
import { createAppearancePage } from './pages/appearance.ts';
import { createDevicesPage } from './pages/devices.ts';
import { createLoginScreenPage } from './pages/login-screen.ts';
import { createSystemPage } from './pages/system.ts';
import { loadStyle } from './style.ts';
import { createFileDialog, getChosenPath } from './widgets/file-dialog.ts';

const PAGE_BUILDERS = [createAppearancePage, createLoginScreenPage, createDevicesPage, createSystemPage];

const CHANGE_DELAY_MS = 100;

const createMenu = (): Gio.Menu => {
	const menu = new Gio.Menu();
	const sections = [
		[
			['Copy Desktop Settings', 'win.copy-session'],
			['Revert to Applied Settings', 'win.revert'],
		],
		[
			['Import from File…', 'win.import'],
			['Export to File…', 'win.export'],
		],
		[['Reset Login Screen…', 'win.reset']],
	] as const;
	for (const items of sections) {
		const section = new Gio.Menu();
		for (const [label, action] of items) {
			section.append(label, action);
		}
		menu.append_section(null, section);
	}
	return menu;
};

const createSettingsDialog = (title: string): Gtk.FileDialog => {
	const filter = new Gtk.FileFilter({ name: 'JSON' });
	filter.add_pattern('*.json');
	return createFileDialog({ title, filter });
};

/** The main window of Doorstep. */
export class MainWindow extends Adw.ApplicationWindow {
	readonly #settingsFile = defaultSettingsPath();
	readonly #store: SettingsStore;
	readonly #toastOverlay = new Adw.ToastOverlay();
	readonly #spinner = new Adw.Spinner({ visible: false, valign: Gtk.Align.CENTER });
	readonly #applyButton = new Gtk.Button({ label: 'Apply', cssClasses: ['suggested-action'] });
	#isBusy = false;
	#changeSourceId: number | null = null;

	constructor(params: Partial<Adw.ApplicationWindow.ConstructorProps> = {}) {
		super({ title: 'Doorstep', defaultWidth: 900, defaultHeight: 680, widthRequest: 360, ...params });
		loadStyle();

		this.#store = new SettingsStore(readStockSettings('/'), this.#load());
		this.#store.subscribe(() => this.#queueChangeHandling());

		this.#addActions();
		this.#applyButton.connect('clicked', () => void this.#apply());
		this.connect('notify::is-active', () => {
			if (this.isActive) {
				this.#updateApplyState();
			}
		});
		this.connect('destroy', () => this.#savePendingChanges());
		this.content = this.#createContent();
		this.#updateApplyState();
	}

	// #region layout
	#createContent(): Gtk.Widget {
		const context: PageContext = {
			store: this.#store,
			toast: (title) => this.#showToast(title),
			runBusy: (operation) => this.#runBusy(operation),
		};
		const stack = new Adw.ViewStack();
		for (const createPage of PAGE_BUILDERS) {
			const page = createPage(context);
			stack.add_titled_with_icon(page, page.title, page.title, page.iconName ?? '');
		}

		const switcher = new Adw.ViewSwitcherSidebar({ stack });
		const sidebarHeader = new Adw.HeaderBar();
		sidebarHeader.pack_end(
			new Gtk.MenuButton({
				iconName: 'open-menu-symbolic',
				menuModel: createMenu(),
				tooltipText: 'Main Menu',
				primary: true,
			}),
		);
		const sidebarToolbar = new Adw.ToolbarView({ content: switcher });
		sidebarToolbar.add_top_bar(sidebarHeader);

		const contentHeader = new Adw.HeaderBar();
		contentHeader.pack_end(this.#applyButton);
		contentHeader.pack_end(this.#spinner);
		const contentToolbar = new Adw.ToolbarView({ content: stack });
		contentToolbar.add_top_bar(contentHeader);
		const contentPage = new Adw.NavigationPage({ title: 'Doorstep', child: contentToolbar });
		const updateTitle = (): void => {
			contentPage.title = stack.visibleChildName ?? '';
		};
		stack.connect('notify::visible-child', updateTitle);
		updateTitle();

		const splitView = new Adw.NavigationSplitView({
			sidebar: new Adw.NavigationPage({ title: 'Doorstep', child: sidebarToolbar }),
			content: contentPage,
			sidebarWidthFraction: 0.28,
		});
		switcher.connect('activated', () => {
			splitView.showContent = true;
		});
		const breakpoint = Adw.Breakpoint.new(Adw.BreakpointCondition.parse('max-width: 550sp'));
		breakpoint.add_setter(splitView, 'collapsed', true);
		this.add_breakpoint(breakpoint);

		this.#toastOverlay.child = splitView;
		return this.#toastOverlay;
	}

	#showToast(title: string): void {
		this.#toastOverlay.add_toast(new Adw.Toast({ title, useMarkup: false }));
	}
	// #endregion

	// #region state
	#load(): Settings {
		try {
			return loadSettings(this.#settingsFile);
		} catch (error) {
			logError(error);
			// the first change would overwrite the file otherwise
			GLib.rename(this.#settingsFile, `${this.#settingsFile}.bak`);
			this.#showToast('Settings could not be read; the file was renamed to settings.json.bak');
			return {};
		}
	}

	#save(): void {
		try {
			saveSettings(this.#store.current, this.#settingsFile);
		} catch (error) {
			this.#showToast(`Failed to save settings: ${getErrorMessage(error)}`);
		}
	}

	#cancelChangeHandling(): boolean {
		if (this.#changeSourceId === null) {
			return false;
		}
		GLib.source_remove(this.#changeSourceId);
		this.#changeSourceId = null;
		return true;
	}

	#savePendingChanges(): void {
		if (this.#cancelChangeHandling()) {
			this.#save();
		}
	}

	#updateApplyState(): void {
		this.#applyButton.sensitive = !this.#isBusy && !isApplied('/', this.#store.current);
		this.#spinner.visible = this.#isBusy;
	}

	// saving and comparing both access the disk, which is too slow for every keystroke
	#queueChangeHandling(): void {
		this.#cancelChangeHandling();
		this.#changeSourceId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, CHANGE_DELAY_MS, () => {
			this.#changeSourceId = null;
			this.#save();
			this.#updateApplyState();
			return GLib.SOURCE_REMOVE;
		});
	}

	async #runBusy(operation: () => Promise<void>): Promise<void> {
		if (this.#isBusy) {
			return;
		}
		this.#isBusy = true;
		this.#updateApplyState();
		try {
			await operation();
		} catch (error) {
			this.#showToast(getErrorMessage(error));
		} finally {
			this.#isBusy = false;
			this.#updateApplyState();
		}
	}
	// #endregion

	// #region actions
	#addActions(): void {
		const actions: Record<string, () => void> = {
			'log-out': () => this.#logOut(),
			'copy-session': () => {
				this.#store.merge(readSessionSettings());
				this.#showToast('Desktop settings copied');
			},
			revert: () => {
				const { settings } = readAppliedState('/');
				if (Object.keys(settings).length === 0) {
					this.#showToast('No settings have been applied yet');
					return;
				}
				this.#store.replace(settings);
				this.#showToast('Reverted to applied settings');
			},
			import: () => this.#import(),
			export: () => this.#export(),
			reset: () => this.#confirmReset(),
		};
		for (const [name, callback] of Object.entries(actions)) {
			const action = new Gio.SimpleAction({ name });
			action.connect('activate', callback);
			this.add_action(action);
		}
	}

	#apply(): Promise<void> {
		return this.#runBusy(async () => {
			await applySettings({ root: '/', settings: this.#store.current });
			this.#toastOverlay.add_toast(
				new Adw.Toast({
					title: 'Settings applied',
					buttonLabel: 'Log Out',
					actionName: 'win.log-out',
				}),
			);
		});
	}

	#logOut(): void {
		try {
			Gio.Subprocess.new(['gnome-session-quit', '--logout'], Gio.SubprocessFlags.NONE);
		} catch (error) {
			this.#showToast(`Failed to log out: ${getErrorMessage(error)}`);
		}
	}

	#import(): void {
		const dialog = createSettingsDialog('Import Settings');
		dialog.open(this, null, (_dialog, result) => {
			const path = getChosenPath(() => dialog.open_finish(result));
			if (path === null) {
				return;
			}
			try {
				const settings = loadSettings(path);
				if (Object.keys(settings).length === 0) {
					this.#showToast('The file contains no Doorstep settings');
					return;
				}
				// merging drops values that are stock here, but were not where the file was exported
				this.#store.replace({});
				this.#store.merge(settings);
				this.#showToast('Settings imported');
			} catch (error) {
				this.#showToast(getErrorMessage(error));
			}
		});
	}

	#export(): void {
		const dialog = createSettingsDialog('Export Settings');
		dialog.initialName = 'doorstep.json';
		dialog.save(this, null, (_dialog, result) => {
			const path = getChosenPath(() => dialog.save_finish(result));
			if (path === null) {
				return;
			}
			try {
				saveSettings(this.#store.current, path);
				this.#showToast('Settings exported');
			} catch (error) {
				this.#showToast(`Failed to export settings: ${getErrorMessage(error)}`);
			}
		});
	}

	#confirmReset(): void {
		const dialog = new Adw.AlertDialog({
			heading: 'Reset Login Screen?',
			body: 'This undoes everything applied by Doorstep, except copied keyboard layouts, and resets all settings to their defaults.',
		});
		dialog.add_response('cancel', 'Cancel');
		dialog.add_response('reset', 'Reset');
		dialog.set_response_appearance('reset', Adw.ResponseAppearance.DESTRUCTIVE);
		dialog.set_default_response('cancel');
		dialog.connect('response', (_dialog, response) => {
			if (response === 'reset') {
				void this.#runBusy(async () => {
					await resetSettings('/');
					this.#store.replace({});
					this.#showToast('Login screen reset');
				});
			}
		});
		dialog.present(this);
	}
	// #endregion

	static {
		GObject.registerClass({ GTypeName: 'DoorstepMainWindow' }, this);
	}
}
