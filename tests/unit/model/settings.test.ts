import { safeParse } from 'valibot';
import { expect, it } from 'vitest';
import { initSettings, isEffectOn, SettingsSchema } from '@/domain/mix-settings';

it.each([
  { speed: 2.01 },
  { speed: NaN },
  { chain: ['pitch', 'tape', 'distortion', 'reverb', 'reverb'] },
  { chain: ['pitch', 'tape', 'reverb'] },
])('rejects invalid saved settings: %o', (overrides) => {
  expect(safeParse(SettingsSchema, { ...initSettings, ...overrides }).success).toBe(false);
});

it('adds missing effects without undoing a saved nondefault order', () => {
  const { chain } = initSettings;
  const legacy = { ...initSettings, chain: ['tape', 'reverb', 'distortion', 'pitch'] };
  expect(safeParse(SettingsSchema, legacy)).toMatchObject({
    success: true,
    output: { chain: ['tape', 'eq', 'reverb', 'distortion', 'pitch', 'clipper'] },
  });
  expect(legacy.chain).not.toContain('eq');
  expect(safeParse(SettingsSchema, initSettings)).toMatchObject({ success: true, output: { chain } });
});

it('activates tape when either setting leaves bypass, but requires the EQ switch', () => {
  expect(isEffectOn('tape', initSettings)).toBe(false);
  expect(isEffectOn('tape', { ...initSettings, tapeWow: 1 })).toBe(true);
  expect(isEffectOn('tape', { ...initSettings, tapeTone: 10 })).toBe(true);
  const eq = { ...initSettings.eq, low: { ...initSettings.eq.low, gain: 6 } };
  expect(isEffectOn('eq', { ...initSettings, eq })).toBe(false);
  expect(isEffectOn('eq', { ...initSettings, eq: { ...eq, enabled: true } })).toBe(true);
});
