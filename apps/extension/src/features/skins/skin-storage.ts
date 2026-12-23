import { presetNameSchema } from '@nightcorify/formats/presets/preset-names';
import { cassetteSkin } from '@nightcorify/formats/skins/built-in-skins';
import { ImagePositionSchema } from '@nightcorify/formats/skins/image-position';
import { ColorSchemeSchema } from '@nightcorify/formats/skins/skin-colors';
import { takenSkinNames, uniqueSkinName, uniqueSkinNames } from '@nightcorify/formats/skins/skin-names';
import type { Skin } from '@nightcorify/formats/skins/skin-types';
import * as v from 'valibot';
import { readStorage, watchStorage, writeStorage } from '@/extension/browser-local-storage';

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
    bannerPosition: v.optional(ImagePositionSchema),
    cover: v.optional(v.string()),
    coverPosition: v.optional(ImagePositionSchema),
  }),
);

export async function loadActiveSkinId(): Promise<string> {
  const stored = await readStorage(activeKey);
  return typeof stored === 'string' ? stored : cassetteSkin.id;
}

export async function loadCustomSkins(): Promise<Skin[]> {
  const stored = await readStorage(customKey);
  if (stored === undefined) {
    return [];
  }

  return v.parse(CustomSkinsSchema, stored);
}

export function watchSkins(listener: () => void): () => void {
  return watchStorage([activeKey, customKey], listener);
}

export function storeActiveSkinId(id: string): Promise<void> {
  return writeStorage({ [activeKey]: id });
}

function changeCustomSkins<T>(change: (current: Skin[]) => { next: Skin[]; result: T }): Promise<T> {
  return navigator.locks.request(writeLock, async () => {
    const { next, result } = change(await loadCustomSkins());
    await writeStorage({ [customKey]: next });
    return result;
  });
}

export function writeCustomSkin(skin: Skin): Promise<{ saved: Skin; replaced?: Skin | undefined }> {
  return changeCustomSkins((current) => {
    const replaced = current.find(({ id }) => id === skin.id);
    if (!replaced && current.length >= customSkinLimit) {
      throw new Error('Too many custom skins.');
    }

    const saved = { ...skin, name: uniqueSkinName(skin.name, takenSkinNames(current, skin.id)) };
    const next = replaced ? current.map((entry) => (entry.id === skin.id ? saved : entry)) : [...current, saved];
    return { next, result: { saved, replaced } };
  });
}

export function addCustomSkins(skins: readonly Skin[]): Promise<Skin[]> {
  return changeCustomSkins((current) => {
    if (current.length + skins.length > customSkinLimit) {
      throw new Error('Too many custom skins.');
    }

    const added = uniqueSkinNames(skins, takenSkinNames(current));
    return { next: [...current, ...added], result: added };
  });
}

export function removeCustomSkin(id: string): Promise<Skin | undefined> {
  return changeCustomSkins((current) => ({
    next: current.filter((skin) => skin.id !== id),
    result: current.find((skin) => skin.id === id),
  }));
}
