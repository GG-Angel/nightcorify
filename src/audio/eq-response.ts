import { highshelf, lowshelf, magnitude, peaking, type BiquadCoef } from '@audio/biquad';
import type { EqBand, EqSettings } from '@/mix/eq';

export type EqParameters = readonly [frequency: number, gain: number, shape: number];

export function eqParameters(eq: EqSettings, band: EqBand) {
  const { frequency, gain } = eq[band];
  return [frequency, gain, band === 'mid' ? eq.mid.q : eq[band].slope] as const;
}

export function eqCoefficients(band: EqBand, [frequency, gain, shape]: EqParameters, sampleRate: number): BiquadCoef {
  if (gain === 0) return { b0: 1, b1: 0, b2: 0, a1: 0, a2: 0 };
  const cutoff = Math.min(frequency, sampleRate * 0.499);
  if (band === 'mid') return peaking(cutoff, shape, sampleRate, gain);

  const a = 10 ** (gain / 40);
  const q = 1 / Math.sqrt((a + 1 / a) * (1 / shape - 1) + 2);
  const shelf = band === 'low' ? lowshelf : highshelf;
  return shelf(cutoff, q, sampleRate, gain);
}

export function eqMagnitudeDb(coefficients: BiquadCoef, frequency: number, sampleRate: number) {
  return 20 * Math.log10(magnitude(coefficients, frequency, sampleRate));
}
