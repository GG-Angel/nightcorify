import { scopePoints, type ClipScope } from '@/mix/clip-scope';
import type { Mix } from '@/mix/state';
import { warn } from '@/utils/log';
import { getPopupElement } from '../element';

const intervalMs = 50;
const retryIntervalMs = 1000;
const midpoint = 40;
const scale = 36 / 1.25;
const y = (sample: number) => midpoint - sample * scale;
const pointX = Array.from({ length: scopePoints }, (_, i) => ((80 * i) / (scopePoints - 1)).toFixed(2));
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
    const settings = mix.mode === 'full' ? mix.settings : undefined;
    const enabled = settings?.clipperEnabled === true;
    drive.disabled = ceiling.disabled = !enabled;
    if (enabled) {
      const limit = 10 ** (settings.clipperCeiling / 20);
      guides.setAttribute('d', `M0 ${y(limit)}H80 M0 ${y(-limit)}H80`);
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
