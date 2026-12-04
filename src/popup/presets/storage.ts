import * as v from 'valibot';
import { browser } from 'wxt/browser';
import { warn } from '@/utils/log';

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
  if (stored === undefined) return;
  const parsed = v.safeParse(v.record(v.pipe(v.string(), v.maxLength(presetNameMaxLength)), schema), stored);
  if (parsed.success) return parsed.output;
  warn(loadFailureMessage, parsed.issues);
}

export function writePresets<T>(key: string, presets: Record<string, T>) {
  return browser.storage.local.set({ [key]: presets });
}
