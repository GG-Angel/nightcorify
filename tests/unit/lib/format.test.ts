import { expect, it } from 'vitest';
import { initSettings, type Effect, type Settings } from '@/domain/mix-settings';
import { summarizeEffect } from '@/features/effects/format-effect-summary';
import { formatSetting } from '@/lib/format-audio-settings';

it('formats playback speed and signed pitch for the controls', () => {
  expect(formatSetting.speed(1)).toBe('1.00x');
  expect(formatSetting.pitchShift(12)).toBe('+12 st');
  expect(formatSetting.pitchShift(-3)).toBe('-3 st');
});

it.each<{ effect: Effect; settings: Partial<Settings>; summary: string }>([
  { effect: 'reverb', settings: { reverb: 100, reverbDecay: 8 }, summary: '100% · 8.0 s' },
  { effect: 'distortion', settings: { distortionDrive: 40, distortionMix: 35 }, summary: '40% · 35%' },
  { effect: 'tape', settings: { tapeTone: 10.7, tapeWow: 30 }, summary: '10.7 kHz · 30%' },
])('summarizes $effect using the relevant settings', ({ effect, settings, summary }) => {
  expect(summarizeEffect(effect, { ...initSettings, ...settings })).toBe(summary);
});

it('counts nonflat EQ bands, not frequency edits', () => {
  const eq = { ...initSettings.eq, low: { ...initSettings.eq.low, frequency: 200 } };
  expect(summarizeEffect('eq', { ...initSettings, eq })).toBe('flat');
  eq.low.gain = 3;
  expect(summarizeEffect('eq', { ...initSettings, eq })).toBe('1 band adjusted');
  eq.high = { ...eq.high, gain: -3 };
  expect(summarizeEffect('eq', { ...initSettings, eq })).toBe('2 bands adjusted');
});
