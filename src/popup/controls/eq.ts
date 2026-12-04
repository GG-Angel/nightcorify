import { eqCoefficients, eqMagnitudeDb, eqParameters } from '@/audio/eq-response';
import { eqBands, eqLimits, eqMatches, initEq, type EqBand, type EqSettings } from '@/mix/eq';
import type { Mix } from '@/mix/state';
import { getPopupElement } from '../element';
import { mixControls } from './dom';

const graph = getPopupElement('eq-graph', SVGSVGElement);
const response = getPopupElement('eq-response', SVGPathElement);
const overflow = getPopupElement('eq-overflow', SVGTextElement);
const handles = getPopupElement('eq-handles', SVGGElement);
const selectors = getPopupElement('eq-band-selectors', HTMLFieldSetElement);
const frequencyInput = getPopupElement('eq-frequency', HTMLInputElement);
const gainInput = getPopupElement('eq-gain', HTMLInputElement);
const shapeInput = getPopupElement('eq-shape', HTMLInputElement);
const shapeLabel = getPopupElement('eq-shape-label', HTMLSpanElement);
const reset = getPopupElement('eq-reset', HTMLButtonElement);
const left = 37;
const top = 14;
const width = 249;
const height = 112;
const { min: minFrequency, max: maxFrequency } = eqLimits.frequency;
const maxGain = eqLimits.gain.max;
const span = maxFrequency / minFrequency;
const toX = (frequency: number) => left + (width * Math.log(frequency / minFrequency)) / Math.log(span);
const toY = (gain: number) => top + (height * (maxGain - gain)) / (2 * maxGain);
const clamp = (value: number) => Math.min(1, Math.max(0, value));
const frequencySamples = Array.from({ length: 192 }, (_, i) => minFrequency * span ** (i / 191));

function traceResponse(filters: ReturnType<typeof eqCoefficients>[], sampleRate: number) {
  let above = false;
  let below = false;
  const commands = frequencySamples
    .filter((frequency) => frequency <= sampleRate / 2)
    .map((frequency, index) => {
      const gain = filters.reduce((total, filter) => total + eqMagnitudeDb(filter, frequency, sampleRate), 0);
      above ||= gain > maxGain + 0.0001;
      below ||= gain < -maxGain - 0.0001;
      return `${index === 0 ? 'M' : 'L'}${toX(frequency).toFixed(2)} ${toY(gain).toFixed(2)}`;
    });
  return { path: commands.join(' '), above, below };
}

function overflowMarker(above: boolean, below: boolean) {
  if (above && below) return '↕';
  if (above) return '↑';
  if (below) return '↓';
  return '';
}

export function bindEq(readMix: () => Mix, commit: (mix: Mix) => void) {
  let selected: EqBand = 'low';
  let sampleRate = 48000;
  let lastRendered: EqSettings | undefined;
  let drag: { id: number; band: EqBand; x: number; y: number } | undefined;
  const bands = eqBands.map((band) => ({
    band,
    handle: handles.querySelector<SVGGElement>(`[data-band="${band}"]`)!,
    selector: selectors.querySelector<HTMLButtonElement>(`[data-band="${band}"]`)!,
  }));
  function update(edit: (eq: EqSettings) => EqSettings) {
    const mix = readMix();
    if (mix.mode !== 'full' || mixControls.disabled) return;
    const eq = edit(mix.settings.eq);
    if (!eqMatches(eq, mix.settings.eq)) commit({ ...mix, settings: { ...mix.settings, eq } });
  }

  function render(mix: Mix) {
    if (mix.mode !== 'full') return;
    const { eq } = mix.settings;
    if (lastRendered && eqMatches(eq, lastRendered)) return;
    lastRendered = eq;
    const shape = selected === 'mid' ? 'q' : 'slope';
    const values = eqParameters(eq, selected);
    const fields = [
      [frequencyInput, eqLimits.frequency, values[0]],
      [gainInput, eqLimits.gain, values[1]],
      [shapeInput, eqLimits[shape], values[2]],
    ] as const;
    for (const [input, { min, max, step }, value] of fields) {
      input.min = String(min);
      input.max = String(max);
      input.step = String(step);
      input.value = String(value);
    }
    shapeLabel.textContent = shape === 'q' ? 'Q' : 'Slope';

    for (const { band, handle, selector } of bands) {
      const { frequency, gain } = eq[band];
      const active = String(band === selected);
      handle.setAttribute('transform', `translate(${toX(frequency)} ${toY(gain)})`);
      handle.dataset.selected = active;
      selector.setAttribute('aria-pressed', active);
    }
    const activeHandle = bands.find(({ band }) => band === selected)!.handle;
    if (!drag && handles.lastElementChild !== activeHandle) {
      const focused = document.activeElement === activeHandle;
      handles.append(activeHandle);
      if (focused) activeHandle.focus();
    }
    const filters = eqBands.map((band) => eqCoefficients(band, eqParameters(eq, band), sampleRate));
    const { path, above, below } = traceResponse(filters, sampleRate);
    response.setAttribute('d', path);
    const clipped = overflowMarker(above, below);
    overflow.textContent = clipped;
    overflow.setAttribute('aria-label', clipped ? 'Combined response extends beyond the graph scale' : '');
  }

  function select(band: EqBand) {
    if (mixControls.disabled || selected === band) return;
    selected = band;
    lastRendered = undefined;
    render(readMix());
  }

  for (const input of [frequencyInput, gainInput, shapeInput]) {
    const commitField = () => {
      if (!input.reportValidity()) return;
      const value = input.valueAsNumber;
      let key: 'frequency' | 'gain' | 'q' | 'slope';
      if (input === frequencyInput) key = 'frequency';
      else if (input === gainInput) key = 'gain';
      else key = selected === 'mid' ? 'q' : 'slope';
      update((eq) => ({ ...eq, [selected]: { ...eq[selected], [key]: value } }));
    };
    input.addEventListener('change', commitField);
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') commitField();
    });
  }
  reset.addEventListener('click', () => {
    update((eq) => ({ ...initEq, enabled: eq.enabled }));
    lastRendered = undefined;
    render(readMix());
  });

  const point = (event: PointerEvent) => {
    const matrix = graph.getScreenCTM();
    return matrix && new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
  };
  for (const { band, handle, selector } of bands) {
    selector.addEventListener('click', () => select(band));
    handle.addEventListener('pointerdown', (event) => {
      const mix = readMix();
      if (mix.mode !== 'full' || mixControls.disabled || !event.isPrimary || event.button !== 0 || drag) return;
      const start = point(event);
      if (!start) return;
      const { frequency, gain } = mix.settings.eq[band];
      drag = { id: event.pointerId, band, x: start.x - toX(frequency), y: start.y - toY(gain) };
      handle.setPointerCapture(event.pointerId);
      handle.focus();
      select(band);
    });
    handle.addEventListener('pointermove', (event) => {
      if (drag?.id !== event.pointerId || drag.band !== band) return;
      const current = point(event);
      if (!current) return;
      const x = clamp((current.x - drag.x - left) / width);
      const y = clamp((current.y - drag.y - top) / height);
      const frequency = Math.round(minFrequency * span ** x);
      const gain = Math.round(((1 - 2 * y) * maxGain) / eqLimits.gain.step) * eqLimits.gain.step;
      update((eq) => ({ ...eq, [band]: { ...eq[band], frequency, gain } }));
    });
    handle.addEventListener('lostpointercapture', (event) => {
      if (drag?.id !== event.pointerId) return;
      drag = undefined;
      lastRendered = undefined;
      render(readMix());
    });
  }

  return {
    render,
    setSampleRate(rate: number) {
      if (rate === sampleRate) return;
      sampleRate = rate;
      lastRendered = undefined;
      render(readMix());
    },
  };
}
