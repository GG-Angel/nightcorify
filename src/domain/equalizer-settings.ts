import * as v from 'valibot';
import { numberInRange, type NumberLimits } from '@/lib/number-in-range';

export interface ShelfBandSettings {
  frequency: number;
  gain: number;
  slope: number;
}
export interface PeakBandSettings {
  frequency: number;
  gain: number;
  q: number;
}
export interface EqSettings {
  enabled: boolean;
  low: ShelfBandSettings;
  mid: PeakBandSettings;
  high: ShelfBandSettings;
}

export const eqLimits: Record<'frequency' | 'gain' | 'q' | 'slope', NumberLimits> = {
  frequency: { min: 20, max: 20000, step: 1 },
  gain: { min: -12, max: 12, step: 0.5 },
  q: { min: 0.3, max: 8, step: 0.1 },
  slope: { min: 0.25, max: 1, step: 0.05 },
};

const frequency = numberInRange(eqLimits.frequency);
const gain = numberInRange(eqLimits.gain);
const shelf = v.object({ frequency, gain, slope: numberInRange(eqLimits.slope) });

export const EqSchema: v.GenericSchema<EqSettings> = v.object({
  enabled: v.boolean(),
  low: shelf,
  mid: v.object({ frequency, gain, q: numberInRange(eqLimits.q) }),
  high: shelf,
});

export const eqBandId = { low: 'low', mid: 'mid', high: 'high' } as const;
export type EqBand = (typeof eqBandId)[keyof typeof eqBandId];
export const eqBands: EqBand[] = Object.values(eqBandId);

export const flatEqGainDb = 0;
const defaultShelfSlope = 1;
export const initEq: EqSettings = {
  enabled: false,
  low: { frequency: 120, gain: flatEqGainDb, slope: defaultShelfSlope },
  mid: { frequency: 1000, gain: flatEqGainDb, q: 1 },
  high: { frequency: 6000, gain: flatEqGainDb, slope: defaultShelfSlope },
};

export function eqMatches(a: EqSettings, b: EqSettings): boolean {
  return (
    a.enabled === b.enabled &&
    a.low.slope === b.low.slope &&
    a.mid.q === b.mid.q &&
    a.high.slope === b.high.slope &&
    eqBands.every((band) => a[band].frequency === b[band].frequency && a[band].gain === b[band].gain)
  );
}
