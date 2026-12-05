import { useEffect, useRef } from 'react';
import { millisecondsPerSecond } from '@/lib/units';
import { PresetDuplicateNumber } from '../PresetDuplicateNumber';
import type { PresetName } from '../../../features/presets/types';

const marqueePixelsPerSecond = 25;
const marqueePauseMs = 3000;
const marqueeFadePx = 12;

type PresetLabelProps = {
  label: PresetName;
  unsaved: boolean;
};

export function PresetLabel({ label: preset, unsaved }: Readonly<PresetLabelProps>) {
  const label = useRef<HTMLSpanElement>(null);
  const clip = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const text = label.current;
    const frame = clip.current;
    if (!text || !frame) return;
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    let animations: Animation[] = [];
    function cancel() {
      for (const animation of animations) animation.cancel();
      animations = [];
    }
    const measure = () => {
      cancel();
      const overflow = text.offsetWidth - frame.clientWidth;
      const fade = `${marqueeFadePx}px`;
      const noFade = '0px';
      frame.style.setProperty('--fade-right', overflow > 0 ? fade : noFade);
      if (overflow <= 0 || reducedMotion.matches) return;
      const duration = (overflow / marqueePixelsPerSecond) * millisecondsPerSecond + marqueePauseMs;
      const hold = marqueePauseMs / 2 / duration;
      const fadeTurn = hold + (1 - 2 * hold) * Math.min(marqueeFadePx / overflow, 0.5);
      const timing = { duration, iterations: Infinity, direction: 'alternate' } as const;
      const end = `${-overflow}px`;
      animations = [
        text.animate(
          [
            { translate: '0', offset: 0 },
            { translate: '0', offset: hold },
            { translate: end, offset: 1 - hold },
            { translate: end, offset: 1 },
          ],
          timing,
        ),
        frame.animate(
          [
            { '--fade-left': noFade, '--fade-right': fade, offset: 0 },
            { '--fade-left': noFade, '--fade-right': fade, offset: hold },
            { '--fade-left': fade, '--fade-right': fade, offset: fadeTurn },
            { '--fade-left': fade, '--fade-right': fade, offset: 1 - fadeTurn },
            { '--fade-left': fade, '--fade-right': noFade, offset: 1 - hold },
            { '--fade-left': fade, '--fade-right': noFade, offset: 1 },
          ],
          timing,
        ),
      ];
    };
    const observer = new ResizeObserver(measure);
    observer.observe(text);
    observer.observe(frame);
    reducedMotion.addEventListener('change', measure);
    return () => {
      observer.disconnect();
      reducedMotion.removeEventListener('change', measure);
      cancel();
    };
  }, []);

  return (
    <span
      id="preset-label"
      className="pointer-events-none absolute inset-y-0 right-5 left-1.25 flex items-center gap-1.5 font-pixel text-[14px] font-bold whitespace-nowrap"
    >
      <span ref={clip} id="preset-clip" className="flex min-w-0 flex-1 overflow-hidden">
        <span ref={label} className="shrink-0">
          {preset.name}
          {unsaved && ' *'}
        </span>
      </span>{' '}
      <PresetDuplicateNumber number={preset.duplicateNumber} />
    </span>
  );
}
