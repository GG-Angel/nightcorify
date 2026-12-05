import { eqCoefficients, eqMagnitudeDb, eqParameters } from '@/domain/eq-response';
import { eqBands, eqLimits, type EqSettings } from '@/domain/eq-settings';
import { formatSvgCoordinate } from '../../format';

export const plot = { x: 37, y: 14, width: 249, height: 112 };
const { min: minFrequency, max: maxFrequency } = eqLimits.frequency;
const maxGain = eqLimits.gain.max;
const span = maxFrequency / minFrequency;
const clamp = (value: number) => Math.min(1, Math.max(0, value));
const frequencySampleCount = 192;
const overflowToleranceDb = 0.0001;
const frequencySamples = Array.from(
  { length: frequencySampleCount },
  (_, i) => minFrequency * span ** (i / (frequencySampleCount - 1)),
);

export const toX = (frequency: number) => plot.x + (plot.width * Math.log(frequency / minFrequency)) / Math.log(span);
export const toY = (gain: number) => plot.y + (plot.height * (maxGain - gain)) / (2 * maxGain);

export function fromPlot(x: number, y: number) {
  const frequency = Math.round(minFrequency * span ** clamp((x - plot.x) / plot.width));
  const gain =
    Math.round(((1 - 2 * clamp((y - plot.y) / plot.height)) * maxGain) / eqLimits.gain.step) * eqLimits.gain.step;
  return { frequency, gain };
}

export function traceResponse(eq: EqSettings, sampleRate: number) {
  const filters = eqBands.map((band) => eqCoefficients(band, eqParameters(eq, band), sampleRate));
  let above = false;
  let below = false;
  const nyquistHz = sampleRate / 2;
  const commands = frequencySamples
    .filter((frequency) => frequency <= nyquistHz)
    .map((frequency, index) => {
      const gain = filters.reduce((total, filter) => total + eqMagnitudeDb(filter, frequency, sampleRate), 0);
      above ||= gain > maxGain + overflowToleranceDb;
      below ||= gain < -maxGain - overflowToleranceDb;
      return `${index === 0 ? 'M' : 'L'}${formatSvgCoordinate(toX(frequency))} ${formatSvgCoordinate(toY(gain))}`;
    });
  return { path: commands.join(' '), overflow: overflowMarker(above, below) };
}

function overflowMarker(above: boolean, below: boolean) {
  if (above && below) return '↕';
  if (above) return '↑';
  if (below) return '↓';
  return '';
}
