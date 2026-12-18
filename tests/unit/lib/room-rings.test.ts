import { expect, it } from 'vitest';
import { roomRingOpacities } from '@/features/effects/room-rings';

it('adds rings and slows their fade as the decay grows', () => {
  const short = roomRingOpacities(100, 0.5);
  const long = roomRingOpacities(100, 8);
  expect(short).toHaveLength(2);
  expect(long).toHaveLength(6);
  expect(short[1]).toBeCloseTo(0.45);
  expect(long[1]).toBeCloseTo(0.85);
});

it('scales every ring with the mix and hides them at zero', () => {
  expect(roomRingOpacities(50, 0.5)).toEqual([0.5, 0.225]);
  expect(roomRingOpacities(0, 8).every((opacity) => opacity === 0)).toBe(true);
});
