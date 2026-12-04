import { scopePoints, type ClipScope } from '@/model/clip-scope';
import { mixMode, type Mix } from '@/model/state';
import { warn } from '@/lib/log';
import { dbToAmplitude, millisecondsPerSecond } from '@/lib/units';
import { getPopupElement } from '../shared/get-popup-element';

const intervalMs = 50;
const retryIntervalMs = millisecondsPerSecond;
const verticalInset = 4;
const amplitudeLimit = 1.25;
const { x: left, y: top, width, height } = getPopupElement('clipper-scope', SVGSVGElement).viewBox.baseVal;
const midpoint = top + height / 2;
const scale = (height / 2 - verticalInset) / amplitudeLimit;
const y = (sample: number) => midpoint - sample * scale;
const pointX = Array.from({ length: scopePoints }, (_, i) => (left + (width * i) / (scopePoints - 1)).toFixed(2));
const plot = (trace: number[]) =>
  trace.map((sample, i) => `${i ? 'L' : 'M'}${pointX[i]} ${y(sample).toFixed(2)}`).join(' ');

export function bindClipScope(
  readMix: () => Mix,
  readTab: () => number | undefined,
  readScope: (tab: number) => Promise<ClipScope | null>,
) {
  const panel = getPopupElement('clipper-panel', HTMLDetailsElement);
  const drive = getPopupElement('clipperDrive', HTMLInputElement);
  const ceiling = getPopupElement('clipperCeiling', HTMLInputElement);
  const guides = getPopupElement('clipper-guides', SVGPathElement);
  const input = getPopupElement('clipper-input', SVGPathElement);
  const output = getPopupElement('clipper-output', SVGPathElement);
  let tab: number | undefined;
  let generation = 0;
  let pending = false;
  let failed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function draw(scope: ClipScope | null) {
    input.setAttribute('d', scope ? plot(scope.input) : '');
    output.setAttribute('d', scope ? plot(scope.output) : '');
  }

  function schedule() {
    if (tab !== undefined && !pending && timer === undefined)
      timer = setTimeout(sample, failed ? retryIntervalMs : intervalMs);
  }

  async function sample() {
    timer = undefined;
    if (tab === undefined) return;
    const request = generation;
    pending = true;
    try {
      const scope = await readScope(tab);
      if (request === generation) {
        failed = false;
        draw(scope);
      }
    } catch (error) {
      if (request === generation) {
        if (!failed) warn('Could not update the clip scope.', error);
        failed = true;
        draw(null);
      }
    } finally {
      pending = false;
      schedule();
    }
  }

  function stop() {
    ++generation;
    tab = undefined;
    failed = false;
    clearTimeout(timer);
    timer = undefined;
    draw(null);
  }

  function render() {
    const mix = readMix();
    const settings = mix.mode === mixMode.full ? mix.settings : undefined;
    const enabled = settings?.clipperEnabled === true;
    drive.disabled = ceiling.disabled = !enabled;
    if (enabled) {
      const limit = dbToAmplitude(settings.clipperCeiling);
      const right = left + width;
      guides.setAttribute('d', `M${left} ${y(limit)}H${right} M${left} ${y(-limit)}H${right}`);
    } else {
      guides.setAttribute('d', '');
    }
    const nextTab = mix.enabled && enabled && panel.open && !document.hidden ? readTab() : undefined;
    if (tab !== nextTab) {
      stop();
      tab = nextTab;
    }
    schedule();
  }

  panel.addEventListener('toggle', render);
  document.addEventListener('visibilitychange', render);
  window.addEventListener('pagehide', stop);
  return { render };
}
