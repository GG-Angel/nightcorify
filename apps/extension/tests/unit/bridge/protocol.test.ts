import { safeParse } from 'valibot';
import { expect, it } from 'vitest';
import { ClipScopeSchema, CommandSchema, PlayerStateSchema } from '@/features/playback/player-message-protocol';

const limited = { enabled: true, mode: 'limited', settings: { speed: 0.84, preservePitch: false } };

it('accepts a limited-mode command but requires full settings for full mode', () => {
  const command = { type: 'nightcorify:set', ...limited };
  expect(safeParse(CommandSchema, command)).toMatchObject({ success: true, output: command });
  expect(safeParse(CommandSchema, { ...command, mode: 'full' }).success).toBe(false);
});

it('round-trips the selected preset ID in commands and tab snapshots', () => {
  const mix = { ...limited, userPresetId: 'fb03a75c-349c-4b09-9b11-75504c3bea05' };
  const command = { type: 'nightcorify:set', ...mix };
  const state = { ...mix, phase: 'live' };
  expect(safeParse(CommandSchema, command)).toMatchObject({ success: true, output: command });
  expect(safeParse(PlayerStateSchema, state)).toMatchObject({ success: true, output: state });
  expect(safeParse(PlayerStateSchema, { ...state, userPresetId: 'Late night' }).success).toBe(false);
});

it('allows measured speed outside the slider range but rejects invalid measurements', () => {
  const state = { ...limited, phase: 'off', actual: { speed: 2.5, sampleRate: 48000 } };
  expect(safeParse(PlayerStateSchema, state)).toMatchObject({ success: true, output: state });
  expect(safeParse(PlayerStateSchema, { ...state, actual: { speed: Infinity } }).success).toBe(false);
  expect(safeParse(PlayerStateSchema, { ...state, actual: { speed: 1, sampleRate: 0 } }).success).toBe(false);
});

it('accepts a missing scope or two fixed-size traces with finite samples', () => {
  const trace = Array<number>(128).fill(0);
  expect(safeParse(ClipScopeSchema, null).success).toBe(true);
  expect(safeParse(ClipScopeSchema, { input: trace, output: trace }).success).toBe(true);
  expect(safeParse(ClipScopeSchema, { input: trace, output: trace.slice(1) }).success).toBe(false);
  expect(safeParse(ClipScopeSchema, { input: trace, output: [NaN, ...trace.slice(1)] }).success).toBe(false);
});
