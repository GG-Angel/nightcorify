import { presetNameMaxLength } from '@/features/presets/preset-names';

export const skinNameMaxLength: number = presetNameMaxLength;

export function uniqueSkinName(name: string, taken: ReadonlySet<string>): string {
  let number = 1;
  let candidate = name;
  while (taken.has(candidate)) {
    number += 1;
    const suffix = ` ${number}`;
    candidate = `${name.slice(0, skinNameMaxLength - suffix.length).trimEnd()}${suffix}`;
  }
  return candidate;
}

export function uniqueSkinNames(names: readonly string[], taken: ReadonlySet<string>): string[] {
  const used = new Set(taken);
  return names.map((name) => {
    const unique = uniqueSkinName(name, used);
    used.add(unique);
    return unique;
  });
}
