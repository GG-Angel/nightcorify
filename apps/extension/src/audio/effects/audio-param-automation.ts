// Audio parameter ramps start at the current value, even without native hold support.

import { effectRampSeconds } from './effect-transition-timing';

interface RampPoint {
  setRampPoint(time: number): unknown;
  getValueAtTime(time: number): number | string;
  cancelScheduledValues(time: number): unknown;
  setValueAtTime(value: number | string, time: number): unknown;
}

const needsHoldFallback = () =>
  typeof AudioParam !== 'undefined' && typeof AudioParam.prototype.cancelAndHoldAtTime !== 'function';

const targets = new WeakMap<object, number>();

export function glide(param: Parameters<typeof rampEffect>[0], value: number): void {
  if (targets.get(param) === value) {
    return;
  }

  rampEffect(param, value);
  targets.set(param, value);
}

export function holdRampPoint<T extends RampPoint>(param: T, time: number): T {
  if (needsHoldFallback()) {
    const held = param.getValueAtTime(time);
    param.cancelScheduledValues(time);
    param.setValueAtTime(held, time);
  } else {
    param.setRampPoint(time);
  }

  return param;
}

export function rampEffect(
  param: RampPoint & {
    now(): number;
    units: string;
    rampTo(value: number, duration: number): unknown;
    linearRampToValueAtTime(value: number, end: number): unknown;
    exponentialRampToValueAtTime(value: number, end: number): unknown;
  },
  value: number,
): void {
  if (!needsHoldFallback()) {
    param.rampTo(value, effectRampSeconds);
    return;
  }
  const start = param.now();
  holdRampPoint(param, start);
  const end = start + effectRampSeconds;
  if (param.units === 'frequency' || param.units === 'decibels') {
    param.exponentialRampToValueAtTime(value, end);
  } else {
    param.linearRampToValueAtTime(value, end);
  }
}
