import type { CompleteSettings, SettingId, Settings } from './settings.ts';

/** Access to a single setting in a {@link SettingsStore}. */
export interface Accessor<T> {
	/** read the current value, or the stock value if the setting is unchanged */
	get: () => T;
	/** check whether the setting differs from stock */
	isChanged: () => boolean;
	/** change the setting; choosing the stock value is the same as resetting it */
	set: (value: T) => void;
	/** go back to the stock value */
	reset: () => void;
	/** call a function whenever the setting may have changed */
	subscribe: (callback: () => void) => void;
}

/** Settings being edited, notifying subscribers about changes. */
export class SettingsStore {
	readonly #stock: CompleteSettings;
	#settings: Settings;
	readonly #subscribers = new Set<() => void>();

	/**
	 * @param stock values used for unchanged settings
	 * @param settings settings to start with
	 */
	constructor(stock: CompleteSettings, settings: Settings) {
		this.#stock = stock;
		this.#settings = settings;
	}

	/** Settings changed by the user. Must not be modified. */
	get current(): Settings {
		return this.#settings;
	}

	/**
	 * Replace all settings.
	 *
	 * @param settings new settings
	 */
	replace(settings: Settings): void {
		this.#settings = settings;
		for (const callback of this.#subscribers) {
			callback();
		}
	}

	/**
	 * Change several settings at once, resetting those that match the stock value.
	 *
	 * @param changes settings to change; the others are kept
	 */
	merge(changes: Settings): void {
		const merged = Object.entries({ ...this.#settings, ...changes });
		const stock: Record<string, unknown> = { ...this.#stock };
		this.replace(Object.fromEntries(merged.filter(([id, value]) => value !== stock[id])));
	}

	/**
	 * Call a function after every change.
	 *
	 * @param callback function to call
	 */
	subscribe(callback: () => void): void {
		this.#subscribers.add(callback);
	}

	/**
	 * Get access to a single setting.
	 *
	 * @param id name of the setting
	 * @returns accessor for the setting
	 */
	access<K extends SettingId>(id: K): Accessor<CompleteSettings[K]> {
		return {
			get: () => {
				const changes: Partial<Pick<CompleteSettings, K>> = this.#settings;
				return changes[id] ?? this.#stock[id];
			},
			isChanged: () => this.#settings[id] !== undefined,
			set: (value) => {
				if (value !== this.access(id).get()) {
					this.merge({ [id]: value });
				}
			},
			reset: () => this.merge({ [id]: this.#stock[id] }),
			subscribe: (callback) => this.subscribe(callback),
		};
	}
}
