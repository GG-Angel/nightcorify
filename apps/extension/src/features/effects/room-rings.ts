import { unitLimits } from '@nightcorify/formats/domain/mix-settings';
import { percentPerUnit } from '@nightcorify/formats/lib/units';

const fewestRings = 2;
const mostRings = 6;
const shortestFade = 0.45;
const longestFade = 0.85;

const decayLimits = unitLimits.reverb.decay;
const decayRange = Math.log(decayLimits.max / decayLimits.min);

export function roomRingOpacities(mix: number, decay: number): number[] {
  const length = Math.log(decay / decayLimits.min) / decayRange;
  const ringCount = fewestRings + Math.round(length * (mostRings - fewestRings));
  const fade = shortestFade + length * (longestFade - shortestFade);
  const brightness = mix / percentPerUnit;
  return Array.from({ length: ringCount }, (_, ring) => brightness * fade ** ring);
}
