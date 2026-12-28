/** A value of a setting that the user can choose. */
export interface Choice<T> {
	/** value stored in the settings */
	value: T;
	/** label shown to the user */
	label: string;
}

/**
 * Create a choice for every value of a setting.
 *
 * @param labels label for each value, in the order they are shown
 * @returns the choices
 */
export const labelChoices = <T extends string>(labels: Record<T, string>): Choice<T>[] =>
	// `Object.entries` widens the keys
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion
	Object.entries<string>(labels).map(([value, label]) => ({ value: value as T, label }));

/**
 * Create a choice that is labeled with its own value.
 *
 * @param value value stored in the settings
 * @returns the choice
 */
export const toChoice = (value: string): Choice<string> => ({ value, label: value });
