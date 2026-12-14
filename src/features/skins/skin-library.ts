import { warn } from '@/lib/log';
import { deleteSkinImages, loadSkinImage, storeSkinImages } from './skin-images';
import type { SkinFileEntry } from './skin-file';
import { addCustomSkins, removeCustomSkin, writeCustomSkin } from './skin-storage';
import { skinImageSlots, type Skin, type SkinDraft, type SkinImage } from './skin-types';

const imageIds = (skin: Partial<Pick<Skin, 'banner' | 'cover'>> | undefined) =>
  skinImageSlots.flatMap((slot) => skin?.[slot] ?? []);

const isNewImage = (image: SkinImage | undefined): image is SkinImage => image !== undefined && image.id === undefined;

async function withStoredImages<T>(
  images: ReadonlyArray<SkinImage | undefined>,
  save: (ids: Array<string | undefined>) => Promise<T>,
) {
  const added = images.filter(isNewImage);
  const addedIds = await storeSkinImages(added.map(({ blob }) => blob));
  const ids = images.map((image) => image && (image.id ?? addedIds[added.indexOf(image)]));
  try {
    return await save(ids);
  } catch (error) {
    await deleteSkinImages(addedIds);
    throw error;
  }
}

function deleteUnusedImages(ids: readonly string[]) {
  return deleteSkinImages(ids).catch((error: unknown) => warn('Could not delete unused skin images.', error));
}

export async function loadSkinDraft(skin: Skin, copy: boolean): Promise<SkinDraft> {
  const [banner, cover] = await Promise.all(
    skinImageSlots.map(async (slot) => {
      const id = skin[slot];
      const blob = id === undefined ? undefined : await loadSkinImage(id);
      return blob && { id: copy ? undefined : id, blob };
    }),
  );
  return { name: skin.name, colors: skin.colors, banner, cover };
}

export async function saveSkin(draft: SkinDraft, id: string = crypto.randomUUID()): Promise<Skin> {
  const { saved, replaced } = await withStoredImages([draft.banner, draft.cover], ([banner, cover]) =>
    writeCustomSkin({ id, name: draft.name.trim(), colors: draft.colors, banner, cover }),
  );
  const kept = new Set(imageIds(saved));
  await deleteUnusedImages(imageIds(replaced).filter((imageId) => !kept.has(imageId)));
  return saved;
}

export function importSkins(entries: readonly SkinFileEntry[]): Promise<Skin[]> {
  const images = entries.flatMap(({ banner, cover }) => [banner && { blob: banner }, cover && { blob: cover }]);
  return withStoredImages(images, (ids) =>
    addCustomSkins(
      entries.map(({ name, colors }, index) => ({
        id: crypto.randomUUID(),
        name,
        colors,
        banner: ids[index * 2],
        cover: ids[index * 2 + 1],
      })),
    ),
  );
}

export async function deleteSkin(id: string): Promise<void> {
  await deleteUnusedImages(imageIds(await removeCustomSkin(id)));
}
