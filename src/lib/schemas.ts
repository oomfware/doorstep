import * as v from 'valibot';

import { isRecord } from './json.ts';

/** Values accepted by the schemas of an object's entries. */
export type EntriesOutput<TEntries extends v.ObjectEntries> = v.InferOutput<
	v.ObjectSchema<TEntries, undefined>
>;

/** Inclusive range of accepted numbers. */
export interface NumberRange {
	/** smallest accepted value */
	lower: number;
	/** largest accepted value */
	upper: number;
}

/**
 * Create a schema for a number within a range.
 *
 * @param range accepted values
 * @returns schema that rejects anything else
 */
export const numberInRange = ({ lower, upper }: NumberRange) =>
	v.pipe(v.number(), v.minValue(lower), v.maxValue(upper));

/**
 * Create a schema for an object whose entries are validated independently of each other.
 *
 * @param entries schema of each known entry
 * @returns schema that leaves out unknown and invalid entries, sorts the rest by name, and only rejects
 *   values that are not an object
 */
export const validEntries = <TEntries extends v.ObjectEntries>(entries: TEntries) => {
	const sorted = Object.entries(entries).toSorted(([left], [right]) => (left < right ? -1 : 1));
	return v.pipe(
		v.custom<Record<string, unknown>>(isRecord),
		v.transform((record) => {
			const valid: Record<string, unknown> = {};
			for (const [id, schema] of sorted) {
				if (!Object.hasOwn(record, id)) {
					continue;
				}
				const result = v.safeParse(schema, record[id]);
				if (result.success) {
					valid[id] = result.output;
				}
			}
			// every value was returned by the schema of its entry
			// oxlint-disable-next-line typescript/no-unsafe-type-assertion
			return valid as Partial<EntriesOutput<TEntries>>;
		}),
	);
};
