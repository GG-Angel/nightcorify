import * as v from 'valibot';
import { type JsonFileError, jsonFileBlob, readJsonListFile } from '../lib/json-file';
import { bytesPerMegabyte } from '../lib/units';
import { trimmedPresetNameSchema } from '../presets/preset-names';
import { ImagePositionSchema } from './image-position';
import { type ColorScheme, ColorSchemeSchema } from './skin-colors';

const fileVersion = 1;
export const maxSkinFileMegabytes = 15;
export const maxSkinImageMegabytes = 5;
const maxFileBytes = maxSkinFileMegabytes * bytesPerMegabyte;
const maxSkinImageBytes = maxSkinImageMegabytes * bytesPerMegabyte;
export const skinImageTypes: readonly string[] = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];
export const skinImageTypeNames = 'PNG, JPEG, GIF or WebP';

export const skinImageError = { type: 'type', size: 'size' } as const;
export type SkinImageError = (typeof skinImageError)[keyof typeof skinImageError];

export function checkSkinImage(file: Blob): SkinImageError | undefined {
  if (!skinImageTypes.includes(file.type)) {
    return skinImageError.type;
  }

  if (file.size > maxSkinImageBytes) {
    return skinImageError.size;
  }

  return undefined;
}

export interface SkinFileEntry {
  name: string;
  colors: ColorScheme;
  banner?: Blob | undefined;
  bannerPosition?: number | undefined;
  cover?: Blob | undefined;
  coverPosition?: number | undefined;
}

const dataUrlPattern = /^data:([^;,]+);base64,([A-Za-z\d+/]*={0,2})$/;

function decodeBase64(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) {
    bytes[index] = binary.codePointAt(index) ?? 0;
  }

  return bytes;
}

function decodeDataUrl(url: string): Blob | undefined {
  const [, type, base64] = dataUrlPattern.exec(url) ?? [];
  if (type === undefined || base64 === undefined) {
    return;
  }

  try {
    return new Blob([decodeBase64(base64)], { type });
  } catch {
    return;
  }
}

const ImageSchema = v.pipe(
  v.string(),
  v.rawTransform(({ dataset, addIssue, NEVER }) => {
    const blob = decodeDataUrl(dataset.value);
    if (blob && checkSkinImage(blob) === undefined) {
      return blob;
    }

    addIssue({ message: 'Invalid skin image.' });
    return NEVER;
  }),
);

const skinFileFormat = {
  maxBytes: maxFileBytes,
  list: v.pipe(
    v.object({ version: v.literal(fileVersion), skins: v.array(v.unknown()) }),
    v.transform(({ skins }) => skins),
  ),
  item: v.object({
    name: trimmedPresetNameSchema,
    colors: ColorSchemeSchema,
    banner: v.optional(ImageSchema),
    bannerPosition: v.optional(ImagePositionSchema),
    cover: v.optional(ImageSchema),
    coverPosition: v.optional(ImagePositionSchema),
  }),
};

export function readSkinFile(
  file: Blob,
): Promise<{ items: SkinFileEntry[]; error?: never } | { error: JsonFileError }> {
  return readJsonListFile(file, skinFileFormat);
}

const base64ChunkBytes = 0x8000;

async function encodeDataUrl(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let start = 0; start < bytes.length; start += base64ChunkBytes) {
    binary += String.fromCodePoint(...bytes.subarray(start, start + base64ChunkBytes));
  }
  return `data:${blob.type};base64,${btoa(binary)}`;
}

export async function skinFileBlob(skins: readonly SkinFileEntry[]): Promise<Blob | undefined> {
  const entries = await Promise.all(
    skins.map(async ({ name, colors, banner, bannerPosition, cover, coverPosition }) => ({
      name,
      colors,
      ...(banner && { banner: await encodeDataUrl(banner), bannerPosition }),
      ...(cover && { cover: await encodeDataUrl(cover), coverPosition }),
    })),
  );
  return jsonFileBlob({ version: fileVersion, skins: entries }, maxFileBytes);
}
