import * as v from 'valibot';
import { LimitedSettingsSchema, SettingsSchema } from '@/domain/mix-settings';
import { mixMode } from '@/domain/player-state';
import { presetNameSchema } from './preset-names';
import type { PresetFileEntry } from './preset-types';

const fileVersion = 1;
const maxFileBytes = 1024 * 1024;

export const presetFileError = {
  read: 'read',
  size: 'size',
  format: 'format',
  empty: 'empty',
  preset: 'preset',
} as const;
export type PresetFileError = (typeof presetFileError)[keyof typeof presetFileError];

const FileSchema = v.object({ version: v.literal(fileVersion), presets: v.array(v.unknown()) });
const NameSchema = v.pipe(v.string(), v.trim(), presetNameSchema);
const PresetsSchema = v.array(
  v.variant('mode', [
    v.object({ mode: v.literal(mixMode.full), name: NameSchema, settings: SettingsSchema }),
    v.object({ mode: v.literal(mixMode.limited), name: NameSchema, settings: LimitedSettingsSchema }),
  ]),
);

export async function readPresetFile(
  file: Blob,
): Promise<{ presets: PresetFileEntry[]; error?: never } | { error: PresetFileError }> {
  if (file.size > maxFileBytes) return { error: presetFileError.size };
  let text: string;
  try {
    text = await file.text();
  } catch {
    return { error: presetFileError.read };
  }
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { error: presetFileError.format };
  }
  const parsed = v.safeParse(FileSchema, data);
  if (!parsed.success) return { error: presetFileError.format };
  if (!parsed.output.presets.length) return { error: presetFileError.empty };
  const presets = v.safeParse(PresetsSchema, parsed.output.presets);
  return presets.success ? { presets: presets.output } : { error: presetFileError.preset };
}

export function downloadPresets(presets: readonly PresetFileEntry[]): boolean {
  const file = {
    version: fileVersion,
    presets: presets.map(({ mode, name, settings }) => ({ mode, name, settings })),
  };
  const blob = new Blob([`${JSON.stringify(file, null, 2)}\n`], { type: 'application/json' });
  if (blob.size > maxFileBytes) return false;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'nightcorify-presets.json';
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return true;
}
