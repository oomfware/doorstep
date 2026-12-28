/**
 * Check whether parsed JSON is an object.
 *
 * @param value parsed JSON
 * @returns whether the value is an object rather than an array, a primitive, or null
 */
export const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);
