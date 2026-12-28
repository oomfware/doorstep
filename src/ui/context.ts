import type { SettingsStore } from '../settings/settings-store.ts';

/** Shared state passed to page builders. */
export interface PageContext {
	/** settings being edited */
	store: SettingsStore;
	/** show a toast message */
	toast: (title: string) => void;
	/** run an operation unless another one is running, showing a toast if it fails */
	runBusy: (operation: () => Promise<void>) => Promise<void>;
}
