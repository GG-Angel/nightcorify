import { readFile } from 'node:fs/promises';
import { expect, it } from 'vitest';
import { presetFileBlob, readPresetFile } from '../src/presets/preset-json';
import { readSkinFile, skinFileBlob } from '../src/skins/skin-file';

const fixturesFolder = new URL('./fixtures/', import.meta.url);

const readFixture = (name: string): Promise<string> => readFile(new URL(name, fixturesFolder), 'utf8');

function writtenFile(file: Blob | undefined): Blob {
  if (!file) {
    throw new Error('Expected a file to be written.');
  }

  return file;
}

it('reads a version 1 preset file and writes it back unchanged', async () => {
  const fixture = await readFixture('presets-v1.json');

  const result = await readPresetFile(new Blob([fixture]));
  if (result.error) {
    throw new Error(`Unexpected ${result.error} error.`);
  }

  expect(result.items.map(({ name }) => name)).toEqual(['Late night', 'Slow walk']);

  const written = await writtenFile(presetFileBlob(result.items)).text();
  expect(JSON.parse(written)).toEqual(JSON.parse(fixture));
});

it('reads a version 1 skin file and writes it back unchanged', async () => {
  const fixture = await readFixture('skins-v1.json');

  const result = await readSkinFile(new Blob([fixture]));
  if (result.error) {
    throw new Error(`Unexpected ${result.error} error.`);
  }

  expect(result.items.map(({ name }) => name)).toEqual(['Neon arcade', 'Cassette copy']);

  const written = await writtenFile(await skinFileBlob(result.items)).text();
  expect(JSON.parse(written)).toEqual(JSON.parse(fixture));
});
