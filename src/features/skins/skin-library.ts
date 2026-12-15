import { warn } from '@/lib/log';
import { deleteSkinImages, loadSkinImage, storeSkinImages } from './skin-images';
import type { SkinFileEntry } from './skin-file';
import { addCustomSkins, removeCustomSkin, writeCustomSkin } from './skin-storage';
import type { Skin, SkinDraft, SkinImage } from './skin-types';

type ImageIds = Pick<Skin, 'banner' | 'cover'>;

const imageIds = (skin: Skin | undefined) => [skin?.banner, skin?.cover].filter((id) => id !== undefined);

const isNewImage = (image: SkinImage | undefined): image is SkinImage => image !== undefined && image.id === undefined;

async function withStoredImages<T>(
  drafts: readonly SkinDraft[],
  save: (idsOf: (draft: SkinDraft) => ImageIds) => Promise<T>,
): Promise<T> {
  const added = drafts.flatMap(({ banner, cover }) => [banner, cover]).filter(isNewImage);
  const addedIds = await storeSkinImages(added.map(({ blob }) => blob));
  const idOf = (image: SkinImage | undefined) => image && (image.id ?? addedIds[added.indexOf(image)]);
  try {
    return await save(({ banner, cover }) => ({ banner: idOf(banner), cover: idOf(cover) }));
  } catch (error) {
    await deleteSkinImages(addedIds);
    throw error;
  }
}

function deleteUnusedImages(ids: readonly string[]) {
  return deleteSkinImages(ids).catch((error: unknown) => warn('Could not delete unused skin images.', error));
}

async function loadImage(id: string | undefined, copy: boolean): Promise<SkinImage | undefined> {
  const blob = id === undefined ? undefined : await loadSkinImage(id);
  return blob && { id: copy ? undefined : id, blob };
}

export async function loadSkinDraft(skin: Skin, copy: boolean): Promise<SkinDraft> {
  const [banner, cover] = await Promise.all([loadImage(skin.banner, copy), loadImage(skin.cover, copy)]);
  return { name: skin.name, colors: skin.colors, banner, cover };
}

export async function saveSkin(draft: SkinDraft, id: string = crypto.randomUUID()): Promise<Skin> {
  const { saved, replaced } = await withStoredImages([draft], (idsOf) =>
    writeCustomSkin({ id, name: draft.name.trim(), colors: draft.colors, ...idsOf(draft) }),
  );
  const kept = new Set(imageIds(saved));
  await deleteUnusedImages(imageIds(replaced).filter((imageId) => !kept.has(imageId)));
  return saved;
}

export function importSkins(entries: readonly SkinFileEntry[]): Promise<Skin[]> {
  const drafts = entries.map(({ name, colors, banner, cover }) => ({
    name,
    colors,
    banner: banner && { blob: banner },
    cover: cover && { blob: cover },
  }));
  return withStoredImages(drafts, (idsOf) =>
    addCustomSkins(
      drafts.map((draft) => ({ id: crypto.randomUUID(), name: draft.name, colors: draft.colors, ...idsOf(draft) })),
    ),
  );
}

export async function deleteSkin(id: string): Promise<void> {
  await deleteUnusedImages(imageIds(await removeCustomSkin(id)));
}
