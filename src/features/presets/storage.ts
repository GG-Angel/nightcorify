import * as v from 'valibot';
import { browser } from 'wxt/browser';
import { warn } from '@/lib/log';
import { presetIdSchema } from '@/domain/state';
import type { SavedPreset } from './types';

export const presetNameMaxLength = 24;
const loadFailureMessage = 'Could not load presets.';

export async function loadPresets<T>(key: string, schema: v.GenericSchema<unknown, T>) {
  let stored: unknown;
  try {
    stored = (await browser.storage.local.get(key))[key];
  } catch (error) {
    warn(loadFailureMessage, error);
    return;
  }
  if (stored === undefined) return {};
  const entry = v.object({
    name: v.pipe(v.string(), v.minLength(1), v.maxLength(presetNameMaxLength)),
    settings: schema,
  });
  const library = v.object({ order: v.array(presetIdSchema), entries: v.record(presetIdSchema, entry) });
  const parsed = v.safeParse(library, stored);
  if (!parsed.success) {
    warn(loadFailureMessage, parsed.issues);
    return;
  }
  const { order, entries } = parsed.output;
  const presets: Record<string, SavedPreset<T>> = {};
  for (const id of order) {
    const preset = entries[id];
    if (!preset || Object.hasOwn(presets, id)) {
      warn(loadFailureMessage, 'Invalid preset order.');
      return;
    }
    presets[id] = preset;
  }
  if (order.length !== Object.keys(entries).length) {
    warn(loadFailureMessage, 'Incomplete preset order.');
    return;
  }
  return presets;
}

export function encodePresets<T>(presets: Record<string, SavedPreset<T>>) {
  return { order: Object.keys(presets), entries: presets };
}

export function writePresets(items: Record<string, unknown>) {
  return browser.storage.local.set(items);
}
