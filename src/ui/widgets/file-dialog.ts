import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';

/** Options for {@link createFileDialog}. */
export interface FileDialogOptions {
	/** dialog title */
	title: string;
	/** files that can be chosen */
	filter: Gtk.FileFilter;
}

/**
 * Create a file dialog limited to one kind of file.
 *
 * @param options dialog title and filter
 * @returns the file dialog
 */
export const createFileDialog = ({ title, filter }: FileDialogOptions): Gtk.FileDialog => {
	const filters = new Gio.ListStore({ itemType: Gtk.FileFilter.$gtype });
	filters.append(filter);
	return new Gtk.FileDialog({ title, modal: true, filters, defaultFilter: filter });
};

/**
 * Get the path chosen in a file dialog.
 *
 * @param finish function that finishes the dialog operation
 * @returns chosen path, or null if the dialog was dismissed or the file is not on the local filesystem
 */
export const getChosenPath = (finish: () => Gio.File): string | null => {
	try {
		return finish().get_path();
	} catch {
		return null;
	}
};
