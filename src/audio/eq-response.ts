import type { EqBand, EqSettings } from '@/mix/eq';

export type EqParameters = readonly [frequency: number, gain: number, shape: number];

export function eqParameters(eq: EqSettings, band: EqBand) {
  const { frequency, gain } = eq[band];
  return [frequency, gain, band === 'mid' ? eq.mid.q : eq[band].slope] as const;
}

// Audio EQ Cookbook: peaking EQ and shelves with adjustable S.
export function eqCoefficients(band: EqBand, [frequency, gain, shape]: EqParameters, sampleRate: number) {
  if (gain === 0) return [1, 0, 0, 0, 0] as const;
  const a = 10 ** (gain / 40);
  const angle = (2 * Math.PI * Math.min(frequency, sampleRate * 0.499)) / sampleRate;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const normalize = (b0: number, b1: number, b2: number, a0: number, a1: number, a2: number) =>
    [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0] as const;
  if (band === 'mid') {
    const alpha = s / (2 * shape);
    return normalize(1 + alpha * a, -2 * c, 1 - alpha * a, 1 + alpha / a, -2 * c, 1 - alpha / a);
  }
  const sign = band === 'low' ? 1 : -1;
  const sum = a + 1;
  const diff = a - 1;
  const edge = Math.sqrt(a) * s * Math.sqrt((a + 1 / a) * (1 / shape - 1) + 2);
  return normalize(
    a * (sum - sign * diff * c + edge),
    2 * sign * a * (diff - sign * sum * c),
    a * (sum - sign * diff * c - edge),
    sum + sign * diff * c + edge,
    -2 * sign * (diff + sign * sum * c),
    sum + sign * diff * c - edge,
  );
}

export function eqMagnitudeDb(
  [b0, b1, b2, a1, a2]: ReturnType<typeof eqCoefficients>,
  frequency: number,
  sampleRate: number,
) {
  const angle = (2 * Math.PI * frequency) / sampleRate;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const power = (x0: number, x1: number, x2: number) => ((x0 + x2) * c + x1) ** 2 + ((x0 - x2) * s) ** 2;
  return 10 * Math.log10(power(b0, b1, b2) / power(1, a1, a2));
}
