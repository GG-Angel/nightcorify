import { type EffectUnit, newUnit, unitDefaults } from '@nightcorify/formats/domain/mix-settings';
import { expect, it } from 'vitest';
import { summarizeUnit, unitTitles } from '@/features/effects/format-effect-summary';
import { formatSemitones, formatSpeed } from '@/lib/format-audio-settings';

it('formats playback speed and signed pitch for the controls', () => {
  expect(formatSpeed(1)).toBe('1.00x');
  expect(formatSemitones(12)).toBe('+12 st');
  expect(formatSemitones(-3)).toBe('-3 st');
});

it.each<{ unit: EffectUnit; summary: string }>([
  { unit: { ...unitDefaults.reverb, id: 'reverb-1', on: true, mix: 100, decay: 8 }, summary: '100% · 8.0 s' },
  { unit: newUnit('distortion', []), summary: '40% · 35%' },
  { unit: newUnit('tape', []), summary: '40% · 10.7 kHz · 30%' },
  { unit: newUnit('clipper', []), summary: '-1 dB' },
])('summarizes $unit.type using the relevant settings', ({ unit, summary }) => {
  expect(summarizeUnit(unit)).toBe(summary);
});

it('counts nonflat EQ bands, not frequency edits', () => {
  const eq = { ...unitDefaults.eq, id: 'eq-1', on: true };
  const moved = { ...eq, low: { ...eq.low, frequency: 200 } };
  expect(summarizeUnit(moved)).toBe('flat');
  const lowBoost = { ...moved, low: { ...moved.low, gain: 3 } };
  expect(summarizeUnit(lowBoost)).toBe('1 band adjusted');
  expect(summarizeUnit({ ...lowBoost, high: { ...lowBoost.high, gain: -3 } })).toBe('2 bands adjusted');
});

it('numbers copies of an effect type by position and leaves a lone unit plain', () => {
  const distortion = newUnit('distortion', []);
  const chain = [distortion, newUnit('tape', []), newUnit('distortion', [distortion]), newUnit('eq', [])];
  expect(unitTitles(chain)).toEqual(['Distortion', 'Tape', 'Distortion 2', 'EQ']);
  expect(unitTitles([...chain].reverse())).toEqual(['EQ', 'Distortion', 'Tape', 'Distortion 2']);
});
