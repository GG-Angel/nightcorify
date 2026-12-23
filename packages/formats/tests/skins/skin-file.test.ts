import { expect, it } from 'vitest';
import { jsonFileError } from '../../src/lib/json-file';
import { bytesPerMegabyte } from '../../src/lib/units';
import { cassetteSkin } from '../../src/skins/built-in-skins';
import { maxSkinFileMegabytes, maxSkinImageMegabytes, readSkinFile, skinFileBlob } from '../../src/skins/skin-file';

const colors = cassetteSkin.colors;
const json = (data: unknown) => new Blob([JSON.stringify(data)]);
const pixel = new Blob([new Uint8Array([137, 80, 78, 71, 0, 255])], { type: 'image/png' });
const dataUrl = (bytes: number, type = 'image/png') => `data:${type};base64,${Buffer.alloc(bytes).toString('base64')}`;

it('reads skins, trims names, lowercases colors and decodes images', async () => {
  const file = json({
    version: 1,
    skins: [
      { name: '  Neon arcade ', colors: { ...colors, desk: '#ABCDEF' }, cover: dataUrl(3) },
      { name: 'Tape hiss', colors },
    ],
  });
  const result = await readSkinFile(file);
  if (result.error) {
    throw new Error(`Unexpected ${result.error} error.`);
  }

  const [neon, tape] = result.items;
  expect(neon?.name).toBe('Neon arcade');
  expect(neon?.colors.desk).toBe('#abcdef');
  expect(neon?.cover?.type).toBe('image/png');
  expect(neon?.cover?.size).toBe(3);
  expect(neon?.banner).toBeUndefined();
  expect(tape?.name).toBe('Tape hiss');
});

it('writes a file that reads back with its images and their positions', async () => {
  const blob = await skinFileBlob([{ name: 'Neon arcade', colors, banner: pixel, bannerPosition: 20 }]);
  if (!blob) {
    throw new Error('Expected a skin file.');
  }

  const result = await readSkinFile(blob);
  if (result.error) {
    throw new Error(`Unexpected ${result.error} error.`);
  }

  const [skin] = result.items;
  expect(skin?.colors).toEqual(colors);
  expect(skin?.cover).toBeUndefined();
  expect(skin?.bannerPosition).toBe(20);
  expect(new Uint8Array((await skin?.banner?.arrayBuffer()) ?? [])).toEqual(new Uint8Array(await pixel.arrayBuffer()));
});

it.each([
  [
    'a file over the size limit',
    new Blob([' '.repeat(maxSkinFileMegabytes * bytesPerMegabyte + 1)]),
    jsonFileError.size,
  ],
  [
    'an unreadable file',
    Object.assign(new Blob([' ']), { text: () => Promise.reject(new Error('Gone')) }),
    jsonFileError.read,
  ],
  ['text that is not JSON', new Blob(['skins']), jsonFileError.format],
  ['another file version', json({ version: 2, skins: [{ name: 'Neon', colors }] }), jsonFileError.format],
  ['a preset file', json({ version: 1, presets: [] }), jsonFileError.format],
  ['a file with no skins', json({ version: 1, skins: [] }), jsonFileError.empty],
  [
    'a file with one skin missing a color',
    json({
      version: 1,
      skins: [
        { name: 'Neon', colors },
        { name: 'Tape', colors: { ...colors, live: undefined } },
      ],
    }),
    jsonFileError.item,
  ],
  [
    'a skin with a transparent color',
    json({ version: 1, skins: [{ name: 'Neon', colors: { ...colors, on: '#ff000080' } }] }),
    jsonFileError.item,
  ],
  ['a skin with a blank name', json({ version: 1, skins: [{ name: ' ', colors }] }), jsonFileError.item],
  [
    'a skin with a name over 24 characters',
    json({ version: 1, skins: [{ name: 'N'.repeat(25), colors }] }),
    jsonFileError.item,
  ],
  [
    'a banner that is not an image',
    json({ version: 1, skins: [{ name: 'Neon', colors, banner: dataUrl(3, 'text/html') }] }),
    jsonFileError.item,
  ],
  [
    'a cover over the size limit',
    json({
      version: 1,
      skins: [{ name: 'Neon', colors, cover: dataUrl(maxSkinImageMegabytes * bytesPerMegabyte + 1) }],
    }),
    jsonFileError.item,
  ],
  [
    'a cover from the web',
    json({ version: 1, skins: [{ name: 'Neon', colors, cover: 'https://example.com/a.png' }] }),
    jsonFileError.item,
  ],
])('rejects %s', async (_, file, error) => {
  await expect(readSkinFile(file)).resolves.toEqual({ error });
});
