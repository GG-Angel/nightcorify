import type * as v from 'valibot';
import { type NumberLimits, numberInRange } from '../lib/number-in-range';

export const imagePositionLimits: NumberLimits = { min: 0, max: 100, step: 1 };
export const centeredImagePosition = 50;
export const ImagePositionSchema: v.GenericSchema<number> = numberInRange(imagePositionLimits);

export const positionImage =
  (position: number = centeredImagePosition) =>
  (image: HTMLImageElement | null): void => {
    if (image) {
      image.style.objectPosition = `${position}% ${position}%`;
    }
  };
