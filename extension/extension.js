import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import St from 'gi://St';

import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Background from 'resource:///org/gnome/shell/ui/background.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

// the override lets a nested greeter be tested without writing to /etc
const CONFIG_DIR = GLib.getenv('DOORSTEP_CONFIG_DIR') ?? '/etc/doorstep';

const loadConfig = () => {
	try {
		const [, contents] = GLib.file_get_contents(`${CONFIG_DIR}/greeter.json`);
		return JSON.parse(new TextDecoder().decode(contents));
	} catch (error) {
		if (!(error instanceof GLib.Error && error.matches(GLib.FileError, GLib.FileError.NOENT))) {
			console.error(`doorstep: failed to read configuration: ${error.message}`);
		}
		return {};
	}
};

export default class DoorstepExtension extends Extension {
	#background = null;
	#backgroundGroup = null;
	#backgroundManagers = [];
	#stylesheet = null;

	enable() {
		const { background = null } = loadConfig();

		const stylesheet = Gio.File.new_for_path(`${CONFIG_DIR}/greeter.css`);
		if (stylesheet.query_exists(null)) {
			St.ThemeContext.get_for_stage(global.stage).get_theme().load_stylesheet(stylesheet);
			this.#stylesheet = stylesheet;
		}

		// private to the shell, so a future release may drop it; leave the stock background in that case
		// oxlint-disable-next-line no-underscore-dangle
		const parent = Main.screenShield?._lockDialogGroup;
		if (background !== null && parent) {
			this.#background = background;
			this.#backgroundGroup = new St.Widget({ name: 'doorstepBackgroundGroup' });
			parent.insert_child_at_index(this.#backgroundGroup, 0);
			this.#updateBackgrounds();
			Main.layoutManager.connectObject('monitors-changed', () => this.#updateBackgrounds(), this);
		}
	}

	disable() {
		Main.layoutManager.disconnectObject(this);
		this.#destroyBackgrounds();
		this.#backgroundGroup?.destroy();
		this.#backgroundGroup = null;
		this.#background = null;

		if (this.#stylesheet) {
			St.ThemeContext.get_for_stage(global.stage).get_theme().unload_stylesheet(this.#stylesheet);
			this.#stylesheet = null;
		}
	}

	#destroyBackgrounds() {
		for (const manager of this.#backgroundManagers) {
			manager.destroy();
		}
		this.#backgroundManagers = [];
		this.#backgroundGroup?.destroy_all_children();
	}

	#updateBackgrounds() {
		this.#destroyBackgrounds();

		const { blur = 0, brightness = 1 } = this.#background;
		const { scaleFactor } = St.ThemeContext.get_for_stage(global.stage);
		Main.layoutManager.monitors.forEach((monitor, monitorIndex) => {
			const widget = new St.Widget({
				x: monitor.x,
				y: monitor.y,
				width: monitor.width,
				height: monitor.height,
			});
			if (blur > 0) {
				widget.add_effect(new Shell.BlurEffect({ name: 'blur', radius: blur * scaleFactor }));
			}
			// the image and color come from org.gnome.desktop.background in the greeter's dconf profile
			const manager = new Background.BackgroundManager({
				container: widget,
				monitorIndex,
				controlPosition: false,
				vignette: brightness < 1,
			});
			// a vignette without sharpness dims evenly; the blur effect ignores brightness at a radius of 0
			manager.backgroundActor.content.set({ brightness, vignette_sharpness: 0 });
			this.#backgroundManagers.push(manager);
			this.#backgroundGroup.add_child(widget);
		});
	}
}
