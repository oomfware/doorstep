import Adw from 'gi://Adw';
import GObject from 'gi://GObject';

import { MainWindow } from './window.ts';

/** The GtkApplication for Doorstep, owning the main window. */
export class Application extends Adw.Application {
	constructor(params: Partial<Adw.Application.ConstructorProps> = {}) {
		super(params);
	}

	/** Presents the existing main window, creating one if none is open. */
	vfunc_activate(): void {
		const window = this.activeWindow;
		if (window instanceof MainWindow) {
			window.present();
			return;
		}
		new MainWindow({ application: this }).present();
	}

	static {
		GObject.registerClass({ GTypeName: 'DoorstepApplication' }, this);
	}
}
