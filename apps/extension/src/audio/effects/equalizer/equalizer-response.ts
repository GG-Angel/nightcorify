import { type BiquadCoef, highshelf, lowshelf, magnitude, peaking } from '@audio/biquad';
import { type EqBand, type EqSettings, eqBandId, flatEqGainDb } from '@nightcorify/formats/domain/equalizer-settings';
import { amplitudeToDb, dbToAmplitude } from '@nightcorify/formats/lib/units';

const maxCutoffFractionOfSampleRate = 0.499;

export type EqParameters = readonly [frequency: number, gain: number, shape: number];

export function eqParameters(eq: EqSettings, band: EqBand): readonly [number, number, number] {
  const { frequency, gain } = eq[band];
  return [frequency, gain, band === eqBandId.mid ? eq.mid.q : eq[band].slope] as const;
}

export function eqCoefficients(band: EqBand, [frequency, gain, shape]: EqParameters, sampleRate: number): BiquadCoef {
  if (gain === flatEqGainDb) {
    return { b0: 1, b1: 0, b2: 0, a1: 0, a2: 0 };
  }

  const cutoff = Math.min(frequency, sampleRate * maxCutoffFractionOfSampleRate);
  if (band === eqBandId.mid) {
    return peaking(cutoff, shape, sampleRate, gain);
  }

  const a = dbToAmplitude(gain / 2);
  const q = 1 / Math.sqrt((a + 1 / a) * (1 / shape - 1) + 2);
  const shelf = band === eqBandId.low ? lowshelf : highshelf;
  return shelf(cutoff, q, sampleRate, gain);
}

export function eqMagnitudeDb(coefficients: BiquadCoef, frequency: number, sampleRate: number): number {
  return amplitudeToDb(magnitude(coefficients, frequency, sampleRate));
}
