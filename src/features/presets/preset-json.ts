import * as v from 'valibot';
import { downloadFile } from '@/lib/download-file';
import { jsonFileBlob, readJsonListFile, type JsonFileError } from '@/lib/json-file';
import { LimitedSettingsSchema, SettingsSchema } from '@/domain/mix-settings';
import { mixMode } from '@/domain/player-state';
import { trimmedPresetNameSchema } from './preset-names';
import type { PresetFileEntry } from './preset-types';

const fileVersion = 1;
const maxFileBytes = 1024 * 1024;

const presetFileFormat = {
  maxBytes: maxFileBytes,
  list: v.pipe(
    v.object({ version: v.literal(fileVersion), presets: v.array(v.unknown()) }),
    v.transform(({ presets }) => presets),
  ),
  item: v.variant('mode', [
    v.object({ mode: v.literal(mixMode.full), name: trimmedPresetNameSchema, settings: SettingsSchema }),
    v.object({ mode: v.literal(mixMode.limited), name: trimmedPresetNameSchema, settings: LimitedSettingsSchema }),
  ]),
};

export function readPresetFile(
  file: Blob,
): Promise<{ items: PresetFileEntry[]; error?: never } | { error: JsonFileError }> {
  return readJsonListFile(file, presetFileFormat);
}

export function downloadPresets(presets: readonly PresetFileEntry[]): boolean {
  const file = {
    version: fileVersion,
    presets: presets.map(({ mode, name, settings }) => ({ mode, name, settings })),
  };
  const blob = jsonFileBlob(file, maxFileBytes);
  if (!blob) return false;
  downloadFile(blob, 'nightcorify-presets.json');
  return true;
}
