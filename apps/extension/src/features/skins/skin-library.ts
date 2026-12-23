import type { SkinFileEntry } from '@nightcorify/formats/skins/skin-file';
import type { Skin, SkinDraft, SkinImage } from '@nightcorify/formats/skins/skin-types';
import { warn } from '@nightcorify/ui/lib/log';
import { deleteSkinImages, loadSkinImage, storeSkinImages } from './skin-images';
import { addCustomSkins, removeCustomSkin, writeCustomSkin } from './skin-storage';

type ImageFields = Pick<Skin, 'banner' | 'bannerPosition' | 'cover' | 'coverPosition'>;

const imageIds = (skin: Skin | undefined) => [skin?.banner, skin?.cover].filter((id) => id !== undefined);

const isNewImage = (image: SkinImage | undefined): image is SkinImage => image !== undefined && image.id === undefined;

async function withStoredImages<T>(
  drafts: readonly SkinDraft[],
  save: (imageFieldsOf: (draft: SkinDraft) => ImageFields) => Promise<T>,
): Promise<T> {
  const added = drafts.flatMap(({ banner, cover }) => [banner, cover]).filter(isNewImage);
  const addedIds = await storeSkinImages(added.map(({ blob }) => blob));
  const idOf = (image: SkinImage | undefined) => image && (image.id ?? addedIds[added.indexOf(image)]);
  try {
    return await save(({ banner, cover }) => ({
      banner: idOf(banner),
      bannerPosition: banner?.position,
      cover: idOf(cover),
      coverPosition: cover?.position,
    }));
  } catch (error) {
    await deleteSkinImages(addedIds);
    throw error;
  }
}

function deleteUnusedImages(ids: readonly string[]) {
  return deleteSkinImages(ids).catch((error: unknown) => warn('Could not delete unused skin images.', error));
}

async function loadImage(
  id: string | undefined,
  position: number | undefined,
  copy: boolean,
): Promise<SkinImage | undefined> {
  const blob = id === undefined ? undefined : await loadSkinImage(id);
  return blob && { id: copy ? undefined : id, blob, position };
}

export async function loadSkinDraft(skin: Skin, copy: boolean): Promise<SkinDraft> {
  const [banner, cover] = await Promise.all([
    loadImage(skin.banner, skin.bannerPosition, copy),
    loadImage(skin.cover, skin.coverPosition, copy),
  ]);
  return { name: skin.name, colors: skin.colors, banner, cover };
}

export async function saveSkin(draft: SkinDraft, id: string = crypto.randomUUID()): Promise<Skin> {
  const { saved, replaced } = await withStoredImages([draft], (imageFieldsOf) =>
    writeCustomSkin({ id, name: draft.name.trim(), colors: draft.colors, ...imageFieldsOf(draft) }),
  );
  const kept = new Set(imageIds(saved));
  await deleteUnusedImages(imageIds(replaced).filter((imageId) => !kept.has(imageId)));
  return saved;
}

export function importSkins(entries: readonly SkinFileEntry[]): Promise<Skin[]> {
  const drafts = entries.map(({ name, colors, banner, bannerPosition, cover, coverPosition }) => ({
    name,
    colors,
    banner: banner && { blob: banner, position: bannerPosition },
    cover: cover && { blob: cover, position: coverPosition },
  }));
  return withStoredImages(drafts, (imageFieldsOf) =>
    addCustomSkins(
      drafts.map((draft) => ({
        id: crypto.randomUUID(),
        name: draft.name,
        colors: draft.colors,
        ...imageFieldsOf(draft),
      })),
    ),
  );
}

export async function deleteSkin(id: string): Promise<void> {
  await deleteUnusedImages(imageIds(await removeCustomSkin(id)));
}
