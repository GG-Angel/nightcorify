import * as v from 'valibot';

export const eqLimits = {
  frequency: { min: 20, max: 20000, step: 1 },
  gain: { min: -12, max: 12, step: 0.5 },
  q: { min: 0.3, max: 8, step: 0.1 },
  slope: { min: 0.25, max: 1, step: 0.05 },
};

const range = ({ min, max }: { min: number; max: number }) => v.pipe(v.number(), v.minValue(min), v.maxValue(max));
const frequency = range(eqLimits.frequency);
const gain = range(eqLimits.gain);
const shelf = v.object({ frequency, gain, slope: range(eqLimits.slope) });
export const EqSchema = v.object({
  enabled: v.boolean(),
  low: shelf,
  mid: v.object({ frequency, gain, q: range(eqLimits.q) }),
  high: shelf,
});
export type EqSettings = v.InferOutput<typeof EqSchema>;
export const eqBandId = { low: 'low', mid: 'mid', high: 'high' } as const;
export const eqBands = Object.values(eqBandId);
export type EqBand = (typeof eqBands)[number];
export const initEq: EqSettings = {
  enabled: false,
  low: { frequency: 120, gain: 0, slope: 1 },
  mid: { frequency: 1000, gain: 0, q: 1 },
  high: { frequency: 6000, gain: 0, slope: 1 },
};

export function eqMatches(a: EqSettings, b: EqSettings) {
  return (
    a.enabled === b.enabled &&
    a.low.slope === b.low.slope &&
    a.mid.q === b.mid.q &&
    a.high.slope === b.high.slope &&
    eqBands.every((band) => a[band].frequency === b[band].frequency && a[band].gain === b[band].gain)
  );
}
