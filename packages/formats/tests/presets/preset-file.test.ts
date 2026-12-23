import { expect, it } from 'vitest';
import { initSettings, newUnit } from '../../src/domain/mix-settings';
import { presetFileBlob, readPresetFile } from '../../src/presets/preset-json';
import { jsonFileError } from '../../src/lib/json-file';

const full = { ...initSettings, speed: 1.26, chain: [newUnit('eq', []), newUnit('reverb', [])] };
const limited = { speed: 0.9, preservePitch: true };
const json = (data: unknown) => new Blob([JSON.stringify(data)]);

it('reads full and limited presets and trims their names', async () => {
  const file = json({
    version: 1,
    presets: [
      { mode: 'full', name: '  Late night ', settings: full },
      { mode: 'limited', name: 'Slow', settings: limited },
    ],
  });
  await expect(readPresetFile(file)).resolves.toEqual({
    items: [
      { mode: 'full', name: 'Late night', settings: full },
      { mode: 'limited', name: 'Slow', settings: limited },
    ],
  });
});

it('does not offer an export file that exceeds the import size limit', () => {
  const preset = { mode: 'full', name: 'Late night', settings: full } as const;
  const presets = Array.from({ length: 10_000 }, () => preset);
  expect(presetFileBlob(presets)).toBeUndefined();
});

it.each([
  ['a file over 1 MB', new Blob([' '.repeat(1024 * 1024 + 1)]), jsonFileError.size],
  [
    'an unreadable file',
    Object.assign(new Blob([' ']), { text: () => Promise.reject(new Error('Gone')) }),
    jsonFileError.read,
  ],
  ['text that is not JSON', new Blob(['presets']), jsonFileError.format],
  [
    'another file version',
    json({ version: 2, presets: [{ mode: 'limited', name: 'Slow', settings: limited }] }),
    jsonFileError.format,
  ],
  ['a file with no presets', json({ version: 1, presets: [] }), jsonFileError.empty],
  [
    'a file with one bad preset',
    json({
      version: 1,
      presets: [
        { mode: 'limited', name: 'Slow', settings: limited },
        { mode: 'limited', name: ' ', settings: limited },
      ],
    }),
    jsonFileError.item,
  ],
])('rejects %s', async (_, file, error) => {
  await expect(readPresetFile(file)).resolves.toEqual({ error });
});
