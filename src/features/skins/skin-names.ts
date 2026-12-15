import { presetNameMaxLength } from '@/features/presets/preset-names';
import { builtInSkins } from './built-in-skins';
import type { Skin } from './skin-types';

export const skinNameMaxLength: number = presetNameMaxLength;

export const takenSkinNames = (customSkins: readonly Skin[], exceptId?: string): Set<string> =>
  new Set([...builtInSkins, ...customSkins].filter(({ id }) => id !== exceptId).map(({ name }) => name));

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

export function uniqueSkinNames<T extends { name: string }>(items: readonly T[], taken: ReadonlySet<string>): T[] {
  const used = new Set(taken);
  return items.map((item) => {
    const name = uniqueSkinName(item.name, used);
    used.add(name);
    return { ...item, name };
  });
}
