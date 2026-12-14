import * as v from 'valibot';
import { presetNameSchema } from '@/features/presets/preset-names';
import { ColorSchemeSchema, type ColorScheme } from './skin-colors';

const fileVersion = 1;
const maxFileBytes = 3 * 1024 * 1024;
export const maxSkinImageBytes: number = 1024 * 1024;
export const skinImageTypes: readonly string[] = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];

export const skinFileError = {
  read: 'read',
  size: 'size',
  format: 'format',
  empty: 'empty',
  skin: 'skin',
} as const;
export type SkinFileError = (typeof skinFileError)[keyof typeof skinFileError];

export const skinImageError = { type: 'type', size: 'size' } as const;
export type SkinImageError = (typeof skinImageError)[keyof typeof skinImageError];

export function checkSkinImage(file: Blob): SkinImageError | undefined {
  if (!skinImageTypes.includes(file.type)) return skinImageError.type;
  if (file.size > maxSkinImageBytes) return skinImageError.size;
  return undefined;
}

export interface SkinFileEntry {
  name: string;
  colors: ColorScheme;
  banner?: Blob | undefined;
  cover?: Blob | undefined;
}

const dataUrlPattern = /^data:(image\/(?:png|jpeg|gif|webp));base64,([A-Za-z\d+/]*={0,2})$/;

function decodeDataUrl(url: string): Blob | undefined {
  const [, type, base64] = dataUrlPattern.exec(url) ?? [];
  if (type === undefined || base64 === undefined) return;
  try {
    return new Blob([Uint8Array.from(atob(base64), (character) => character.codePointAt(0) ?? 0)], { type });
  } catch {
    return;
  }
}

const ImageSchema = v.pipe(
  v.string(),
  v.rawTransform(({ dataset, addIssue, NEVER }) => {
    const blob = decodeDataUrl(dataset.value);
    if (blob && blob.size <= maxSkinImageBytes) return blob;
    addIssue({ message: 'Invalid skin image.' });
    return NEVER;
  }),
);

const FileSchema = v.object({ version: v.literal(fileVersion), skins: v.array(v.unknown()) });
const SkinsSchema = v.array(
  v.object({
    name: v.pipe(v.string(), v.trim(), presetNameSchema),
    colors: ColorSchemeSchema,
    banner: v.optional(ImageSchema),
    cover: v.optional(ImageSchema),
  }),
);

export async function readSkinFile(
  file: Blob,
): Promise<{ skins: SkinFileEntry[]; error?: never } | { error: SkinFileError }> {
  if (file.size > maxFileBytes) return { error: skinFileError.size };
  let text: string;
  try {
    text = await file.text();
  } catch {
    return { error: skinFileError.read };
  }
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { error: skinFileError.format };
  }
  const parsed = v.safeParse(FileSchema, data);
  if (!parsed.success) return { error: skinFileError.format };
  if (!parsed.output.skins.length) return { error: skinFileError.empty };
  const skins = v.safeParse(SkinsSchema, parsed.output.skins);
  return skins.success ? { skins: skins.output } : { error: skinFileError.skin };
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
    skins.map(async ({ name, colors, banner, cover }) => ({
      name,
      colors,
      ...(banner && { banner: await encodeDataUrl(banner) }),
      ...(cover && { cover: await encodeDataUrl(cover) }),
    })),
  );
  const blob = new Blob([`${JSON.stringify({ version: fileVersion, skins: entries }, null, 2)}\n`], {
    type: 'application/json',
  });
  return blob.size > maxFileBytes ? undefined : blob;
}
