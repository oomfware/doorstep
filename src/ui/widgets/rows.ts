import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';
import Pango from 'gi://Pango';

import { pathExists } from '../../lib/fs.ts';
import type { Accessor } from '../../settings/settings-store.ts';

import { bind, resetButton } from './binding.ts';
import type { Choice } from './choices.ts';
import { createFileDialog, getChosenPath } from './file-dialog.ts';

/** Options shared by rows that edit a setting. */
export interface SettingRowOptions<T> {
	/** row title */
	title: string;
	/** optional explanation shown below the title */
	subtitle?: string;
	/** setting to edit */
	setting: Accessor<T>;
}

/** Options for {@link comboRow}. */
export interface ComboRowOptions<T> extends SettingRowOptions<T> {
	/** available choices */
	choices: readonly Choice<T>[];
	/** label for a current value that is missing from the choices; the value itself by default */
	formatValue?: (value: T) => string;
}

/** Options for {@link spinRow}. */
export interface SpinRowOptions extends SettingRowOptions<number> {
	/** minimum value */
	lower: number;
	/** maximum value */
	upper: number;
	/** increment for each step */
	step: number;
	/** number of decimal digits to display */
	digits: number;
}

/** Options for {@link colorRow}. */
export interface ColorRowOptions extends SettingRowOptions<string> {
	/** let the user choose transparency */
	withAlpha: boolean;
}

/** Options for {@link actionRow}. */
export interface ActionRowOptions {
	/** row title */
	title: string;
	/** explanation shown below the title */
	subtitle: string;
	/** label of the button */
	buttonLabel: string;
	/** called when the button is clicked; the row is busy until the promise settles */
	onActivate: () => Promise<void>;
}

// titles can contain file names and theme names, which must not be parsed as markup
const rowProps = ({ title, subtitle = '' }: { title: string; subtitle?: string }) => ({
	title,
	subtitle,
	useMarkup: false,
});

/**
 * Create a switch row.
 *
 * @param options row texts and setting
 * @returns the switch row
 */
export const switchRow = (options: SettingRowOptions<boolean>): Adw.SwitchRow => {
	const { setting } = options;
	const row = new Adw.SwitchRow(rowProps(options));
	const change = bind(setting, (value) => {
		row.active = value;
	});
	row.connect('notify::active', () => change(row.active));
	row.add_suffix(resetButton(setting));
	return row;
};

/**
 * Create a combo row.
 *
 * @param options row texts, setting, and choices
 * @returns the combo row
 */
export const comboRow = <T>(options: ComboRowOptions<T>): Adw.ComboRow => {
	const { setting, formatValue = String } = options;
	const choices = [...options.choices];
	const model = Gtk.StringList.new(choices.map((choice) => choice.label));
	const row = new Adw.ComboRow({ ...rowProps(options), model });
	const change = bind(setting, (value) => {
		let index = choices.findIndex((choice) => choice.value === value);
		if (index === -1) {
			index = choices.push({ value, label: formatValue(value) }) - 1;
			model.append(choices[index].label);
		}
		row.selected = index;
	});
	row.connect('notify::selected', () => {
		const choice = choices[row.selected];
		if (choice !== undefined) {
			change(choice.value);
		}
	});
	row.add_suffix(resetButton(setting));
	return row;
};

/**
 * Create a text entry row.
 *
 * @param options row title and setting
 * @returns the entry row
 */
export const entryRow = ({ title, setting }: Omit<SettingRowOptions<string>, 'subtitle'>): Adw.EntryRow => {
	const row = new Adw.EntryRow({ title, useMarkup: false });
	const change = bind(setting, (value) => {
		// setting the text moves the cursor, even if the text is the same
		if (row.text !== value) {
			row.text = value;
		}
	});
	row.connect('notify::text', () => change(row.text));
	row.add_suffix(resetButton(setting));
	return row;
};

/**
 * Create a numeric spin row.
 *
 * @param options row texts, setting, range, step, and digits
 * @returns the spin row
 */
export const spinRow = (options: SpinRowOptions): Adw.SpinRow => {
	const { setting, lower, upper, step, digits } = options;
	const adjustment = new Gtk.Adjustment({ lower, upper, stepIncrement: step, pageIncrement: step * 10 });
	const row = new Adw.SpinRow({ ...rowProps(options), adjustment, digits, numeric: true });
	const change = bind(setting, (value) => {
		row.value = value;
	});
	// repeated steps accumulate floating point errors, e.g. 0.30000000000000004
	row.connect('notify::value', () => change(Number(row.value.toFixed(digits))));
	row.add_suffix(resetButton(setting));
	return row;
};

const toHexColor = (rgba: Gdk.RGBA): string => {
	const channels = [rgba.red, rgba.green, rgba.blue, ...(rgba.alpha < 1 ? [rgba.alpha] : [])];
	return `#${channels
		.map((channel) =>
			Math.round(channel * 255)
				.toString(16)
				.padStart(2, '0'),
		)
		.join('')}`;
};

/**
 * Create a row with a color chooser button.
 *
 * @param options row texts, setting, and whether to allow transparency
 * @returns the action row
 */
export const colorRow = (options: ColorRowOptions): Adw.ActionRow => {
	const { setting, withAlpha } = options;
	const row = new Adw.ActionRow(rowProps(options));
	const button = new Gtk.ColorDialogButton({
		dialog: new Gtk.ColorDialog({ withAlpha }),
		valign: Gtk.Align.CENTER,
	});
	const change = bind(setting, (value) => {
		const rgba = new Gdk.RGBA();
		rgba.parse(value);
		button.rgba = rgba;
	});
	button.connect('notify::rgba', () => change(toHexColor(button.rgba)));
	row.add_suffix(resetButton(setting));
	row.add_suffix(button);
	return row;
};

/**
 * Create a row with a font chooser button.
 *
 * @param options row texts and setting holding a Pango font description
 * @returns the action row
 */
export const fontRow = (options: SettingRowOptions<string>): Adw.ActionRow => {
	const { setting } = options;
	const row = new Adw.ActionRow(rowProps(options));
	const button = new Gtk.FontDialogButton({ dialog: new Gtk.FontDialog(), valign: Gtk.Align.CENTER });
	const change = bind(setting, (value) => {
		button.fontDesc = Pango.FontDescription.from_string(value);
	});
	button.connect('notify::font-desc', () => {
		const description = button.fontDesc;
		if (description !== null) {
			change(description.to_string());
		}
	});
	row.add_suffix(resetButton(setting));
	row.add_suffix(button);
	return row;
};

/**
 * Create a row with a button that opens an image chooser.
 *
 * @param options row texts and setting holding a path
 * @returns the action row
 */
export const imageRow = (options: SettingRowOptions<string>): Adw.ActionRow => {
	const { title, subtitle = '', setting } = options;
	const row = new Adw.ActionRow({ ...rowProps(options), subtitleLines: 1 });
	bind(setting, (value) => {
		if (value === '') {
			row.subtitle = subtitle;
		} else {
			row.subtitle = pathExists(value) ? value : `Not found: ${value}`;
		}
	});
	const button = new Gtk.Button({
		iconName: 'document-open-symbolic',
		tooltipText: 'Choose Image',
		valign: Gtk.Align.CENTER,
		cssClasses: ['flat'],
	});
	button.connect('clicked', () => {
		const filter = new Gtk.FileFilter({ name: 'Images' });
		filter.add_mime_type('image/*');
		const dialog = createFileDialog({ title, filter });
		if (setting.get() !== '') {
			dialog.initialFile = Gio.File.new_for_path(setting.get());
		}
		const root = row.get_root();
		dialog.open(root instanceof Gtk.Window ? root : null, null, (_dialog, result) => {
			const path = getChosenPath(() => dialog.open_finish(result));
			if (path !== null) {
				setting.set(path);
			}
		});
	});
	row.add_suffix(button);
	return row;
};

/**
 * Create a row with a button that starts a longer operation.
 *
 * @param options row texts, button label, and operation
 * @returns the action row
 */
export const actionRow = (options: ActionRowOptions): Adw.ActionRow => {
	const { buttonLabel, onActivate } = options;
	const row = new Adw.ActionRow(rowProps(options));
	const spinner = new Adw.Spinner({ visible: false, valign: Gtk.Align.CENTER });
	const button = new Gtk.Button({ label: buttonLabel, valign: Gtk.Align.CENTER });
	button.connect('clicked', () => {
		button.sensitive = false;
		spinner.visible = true;
		void onActivate().finally(() => {
			button.sensitive = true;
			spinner.visible = false;
		});
	});
	row.add_suffix(spinner);
	row.add_suffix(button);
	return row;
};

/**
 * Create a titled group of rows.
 *
 * @param title group title
 * @param rows rows to add
 * @returns the preferences group
 */
export const rowGroup = (title: string, rows: readonly Gtk.Widget[]): Adw.PreferencesGroup => {
	const group = new Adw.PreferencesGroup({ title });
	for (const row of rows) {
		group.add(row);
	}
	return group;
};
