import * as v from 'valibot';

export const presetNameMaxLength = 24;
export const presetNameSchema: v.GenericSchema<string> = v.pipe(
  v.string(),
  v.minLength(1),
  v.maxLength(presetNameMaxLength),
);
export const trimmedPresetNameSchema: v.GenericSchema<unknown, string> = v.pipe(v.string(), v.trim(), presetNameSchema);

export function numberDuplicateNames<Row>(
  rows: readonly Row[],
  keyOf: (row: Row) => string,
): (Row & { duplicateNumber: number | undefined })[] {
  const counts = new Map<string, number>();
  const numbers = new Map<string, number>();
  for (const row of rows) {
    const key = keyOf(row);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return rows.map((row) => {
    const key = keyOf(row);
    const duplicateNumber = counts.get(key) === 1 ? undefined : (numbers.get(key) ?? 0) + 1;
    if (duplicateNumber !== undefined) {
      numbers.set(key, duplicateNumber);
    }

    return { ...row, duplicateNumber };
  });
}
