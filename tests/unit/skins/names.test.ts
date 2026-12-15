import { expect, it } from 'vitest';
import { parseHexColor } from '@/features/skins/skin-colors';
import { uniqueSkinName, uniqueSkinNames } from '@/features/skins/skin-names';

it('keeps a free name and numbers a taken one', () => {
  expect(uniqueSkinName('Neon', new Set(['Ramune']))).toBe('Neon');
  expect(uniqueSkinName('Ramune', new Set(['Ramune', 'Ramune 2']))).toBe('Ramune 3');
});

it('shortens a long taken name to fit its number', () => {
  const name = 'Vaporwave sunset at mall';
  expect(uniqueSkinName(name, new Set([name]))).toBe('Vaporwave sunset at ma 2');
});

it('numbers repeated names within one import', () => {
  const skins = [{ name: 'Neon' }, { name: 'Neon' }, { name: 'Tape' }];
  expect(uniqueSkinNames(skins, new Set(['Neon']))).toEqual([{ name: 'Neon 2' }, { name: 'Neon 3' }, { name: 'Tape' }]);
});

it.each([
  ['#F472B6', '#f472b6'],
  [' f472b6 ', '#f472b6'],
  ['#abc', '#aabbcc'],
  ['abc', '#aabbcc'],
  ['#f472b', undefined],
  ['#f472b6ff', undefined],
  ['pink', undefined],
])('reads the hex color %j', (typed, color) => {
  expect(parseHexColor(typed)).toBe(color);
});
