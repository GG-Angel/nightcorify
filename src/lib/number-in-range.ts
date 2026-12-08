import * as v from 'valibot';

export interface NumberLimits {
  min: number;
  max: number;
  step: number;
}

export const numberInRange = ({ min, max }: Pick<NumberLimits, 'min' | 'max'>): v.GenericSchema<number> =>
  v.pipe(v.number(), v.minValue(min), v.maxValue(max));
