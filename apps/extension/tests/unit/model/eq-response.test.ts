import type { EqBand } from '@nightcorify/formats/domain/equalizer-settings';
import { expect, it } from 'vitest';
import { type EqParameters, eqCoefficients, eqMagnitudeDb } from '@/audio/effects/equalizer/equalizer-response';

const sampleRate = 48000;
const response = (band: EqBand, parameters: EqParameters, frequency: number) =>
  eqMagnitudeDb(eqCoefficients(band, parameters, sampleRate), frequency, sampleRate);

it('low and high shelves adjust opposite ends of the spectrum', () => {
  const boost = [1000, 6, 1] as const;
  expect(response('low', boost, 20)).toBeCloseTo(6, 2);
  expect(response('low', boost, 20000)).toBeCloseTo(0, 2);
  expect(response('high', boost, 20)).toBeCloseTo(0, 2);
  expect(response('high', boost, 20000)).toBeCloseTo(6, 2);
  expect(response('high', boost, 1000)).toBeCloseTo(3, 2);
});

it('shelf slope changes the transition and bell Q changes the width', () => {
  expect(response('low', [1000, 6, 1], 500)).toBeGreaterThan(response('low', [1000, 6, 0.25], 500));
  expect(response('high', [1000, 6, 1], 2000)).toBeGreaterThan(response('high', [1000, 6, 0.25], 2000));
  expect(response('mid', [1000, -6, 4], 1000)).toBeCloseTo(-6, 2);
  expect(response('mid', [1000, -6, 4], 500)).toBeGreaterThan(response('mid', [1000, -6, 1], 500));
  expect(response('mid', [1000, 0, 1], 1000)).toBe(0);
});
