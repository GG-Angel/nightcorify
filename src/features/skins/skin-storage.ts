import * as v from 'valibot';
import { presetNameSchema } from '@/features/presets/preset-names';
import { readStorage, watchStorage, writeStorage } from '@/extension/browser-local-storage';
import { builtInSkins, cassetteSkinId } from './built-in-skins';
import { ColorSchemeSchema } from './skin-colors';
import { uniqueSkinName, uniqueSkinNames } from './skin-names';
import type { Skin } from './skin-types';

const activeKey = 'scheme';
const customKey = 'customSkins';
const writeLock = 'nightcorify:skins';
export const customSkinLimit = 50;

const CustomSkinsSchema = v.array(
  v.object({
    id: v.pipe(v.string(), v.uuid()),
    name: presetNameSchema,
    colors: ColorSchemeSchema,
    banner: v.optional(v.string()),
    cover: v.optional(v.string()),
  }),
);

export async function loadActiveSkinId(): Promise<string> {
  const stored = await readStorage(activeKey);
  return typeof stored === 'string' ? stored : cassetteSkinId;
}

export async function loadCustomSkins(): Promise<Skin[]> {
  const stored = await readStorage(customKey);
  if (stored === undefined) return [];
  return v.parse(CustomSkinsSchema, stored);
}

export function watchSkins(listener: () => void): () => void {
  return watchStorage([activeKey, customKey], listener);
}

export function storeActiveSkinId(id: string): Promise<void> {
  return writeStorage({ [activeKey]: id });
}

const takenNames = (skins: readonly Skin[], except?: string) =>
  new Set([...builtInSkins, ...skins].filter(({ id }) => id !== except).map(({ name }) => name));

interface SkinsChange<T> {
  next: Skin[];
  items?: object | undefined;
  result: T;
}

function changeCustomSkins<T>(change: (current: Skin[]) => SkinsChange<T> | Promise<SkinsChange<T>>): Promise<T> {
  return navigator.locks.request(writeLock, async () => {
    const { next, items, result } = await change(await loadCustomSkins());
    await writeStorage({ ...items, [customKey]: next });
    return result;
  });
}

export function writeCustomSkin(skin: Skin): Promise<{ saved: Skin; replaced?: Skin | undefined }> {
  return changeCustomSkins((current) => {
    const replaced = current.find(({ id }) => id === skin.id);
    if (!replaced && current.length >= customSkinLimit) throw new Error('Too many custom skins.');
    const saved = { ...skin, name: uniqueSkinName(skin.name, takenNames(current, skin.id)) };
    const next = replaced ? current.map((entry) => (entry.id === skin.id ? saved : entry)) : [...current, saved];
    return { next, result: { saved, replaced } };
  });
}

export function addCustomSkins(skins: readonly Skin[]): Promise<Skin[]> {
  return changeCustomSkins((current) => {
    if (current.length + skins.length > customSkinLimit) throw new Error('Too many custom skins.');
    const names = uniqueSkinNames(
      skins.map(({ name }) => name),
      takenNames(current),
    );
    const added = skins.map((skin, index) => ({ ...skin, name: names[index] ?? skin.name }));
    return { next: [...current, ...added], result: added };
  });
}

export function removeCustomSkin(id: string): Promise<Skin | undefined> {
  return changeCustomSkins(async (current) => ({
    next: current.filter((skin) => skin.id !== id),
    items: (await loadActiveSkinId()) === id ? { [activeKey]: cassetteSkinId } : undefined,
    result: current.find((skin) => skin.id === id),
  }));
}
