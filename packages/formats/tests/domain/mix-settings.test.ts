import { safeParse } from 'valibot';
import { expect, it } from 'vitest';
import {
  initSettings,
  maxChainLength,
  newUnit,
  SettingsSchema,
  settingsMatch,
  unitDefaults,
} from '../../src/domain/mix-settings';

const tape = newUnit('tape', []);
const reverb = newUnit('reverb', []);

it.each([
  { speed: 2.01 },
  { speed: Number.NaN },
  { chain: [tape, tape] },
  { chain: [{ ...tape, type: 'pitch' }] },
  { chain: [{ ...tape, id: 'Tape 1' }] },
  { chain: [{ ...reverb, mix: 101 }] },
  { chain: Array.from({ length: maxChainLength + 1 }, (_, i) => ({ ...tape, id: `tape-${i + 1}` })) },
])('rejects invalid saved settings: %o', (overrides) => {
  expect(safeParse(SettingsSchema, { ...initSettings, ...overrides }).success).toBe(false);
});

it('accepts an empty chain and repeated effect types', () => {
  const distortion = newUnit('distortion', []);
  const chain = [distortion, newUnit('distortion', [distortion])];
  expect(safeParse(SettingsSchema, initSettings).success).toBe(true);
  expect(safeParse(SettingsSchema, { ...initSettings, chain })).toMatchObject({ success: true, output: { chain } });
});

it('numbers a new unit with the lowest free number for its type and starts it on', () => {
  const first = newUnit('distortion', []);
  const third = { ...newUnit('distortion', []), id: 'distortion-3' };
  expect(first).toMatchObject({ id: 'distortion-1', on: true, mix: 35 });
  expect(newUnit('distortion', [first, third]).id).toBe('distortion-2');
  expect(newUnit('eq', [first]).id).toBe('eq-1');
});

it('matches settings by unit order and values, not unit ids', () => {
  const settings = { ...initSettings, chain: [tape, reverb] };
  expect(settingsMatch(settings, { ...settings, chain: [{ ...tape, id: 'tape-2' }, reverb] })).toBe(true);
  expect(settingsMatch(settings, { ...settings, chain: [reverb, tape] })).toBe(false);
  expect(settingsMatch(settings, { ...settings, chain: [{ ...tape, on: false }, reverb] })).toBe(false);
  expect(settingsMatch(settings, { ...settings, chain: [tape] })).toBe(false);
  const eq = { ...unitDefaults.eq, id: 'eq-1', on: true };
  const boosted = { ...eq, low: { ...eq.low, gain: 3 } };
  expect(settingsMatch({ ...initSettings, chain: [eq] }, { ...initSettings, chain: [boosted] })).toBe(false);
});
