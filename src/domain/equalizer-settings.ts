import * as v from 'valibot';
import { numberInRange } from '@/lib/number-in-range';

export const eqLimits = {
  frequency: { min: 20, max: 20000, step: 1 },
  gain: { min: -12, max: 12, step: 0.5 },
  q: { min: 0.3, max: 8, step: 0.1 },
  slope: { min: 0.25, max: 1, step: 0.05 },
};

const frequency = numberInRange(eqLimits.frequency);
const gain = numberInRange(eqLimits.gain);
const shelf = v.object({ frequency, gain, slope: numberInRange(eqLimits.slope) });

export const EqSchema = v.object({
  enabled: v.boolean(),
  low: shelf,
  mid: v.object({ frequency, gain, q: numberInRange(eqLimits.q) }),
  high: shelf,
});
export type EqSettings = v.InferOutput<typeof EqSchema>;

export const eqBandId = { low: 'low', mid: 'mid', high: 'high' } as const;
export const eqBands = Object.values(eqBandId);
export type EqBand = (typeof eqBands)[number];

export const flatEqGainDb = 0;
const defaultShelfSlope = 1;
export const initEq: EqSettings = {
  enabled: false,
  low: { frequency: 120, gain: flatEqGainDb, slope: defaultShelfSlope },
  mid: { frequency: 1000, gain: flatEqGainDb, q: 1 },
  high: { frequency: 6000, gain: flatEqGainDb, slope: defaultShelfSlope },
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
