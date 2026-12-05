import { useEffect, useRef } from 'react';
import { millisecondsPerSecond } from '@/lib/units';

const scrollPixelsPerSecond = 25;
const pauseMs = 3000;
const fadeWidthPx = 12;
const fade = `${fadeWidthPx}px`;
const noFade = '0px';

function animateMarquee(text: HTMLElement, frame: HTMLElement, overflow: number) {
  const duration = (overflow / scrollPixelsPerSecond) * millisecondsPerSecond + pauseMs;
  const hold = pauseMs / 2 / duration;
  const fadeTurn = hold + (1 - 2 * hold) * Math.min(fadeWidthPx / overflow, 0.5);
  const timing = { duration, iterations: Infinity, direction: 'alternate' } as const;
  const end = `${-overflow}px`;

  return [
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
}

export function usePresetMarquee() {
  const textRef = useRef<HTMLSpanElement>(null);
  const frameRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const text = textRef.current;
    const frame = frameRef.current;
    if (!text || !frame) return;

    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    let animations: Animation[] = [];
    function cancel() {
      for (const animation of animations) animation.cancel();
      animations = [];
    }
    const update = () => {
      const overflow = text.offsetWidth - frame.clientWidth;
      cancel();
      frame.style.setProperty('--fade-right', overflow > 0 ? fade : noFade);
      if (overflow > 0 && !reducedMotion.matches) animations = animateMarquee(text, frame, overflow);
    };
    const observer = new ResizeObserver(update);
    observer.observe(text);
    observer.observe(frame);
    reducedMotion.addEventListener('change', update);
    return () => {
      observer.disconnect();
      reducedMotion.removeEventListener('change', update);
      cancel();
    };
  }, []);

  return { textRef, frameRef };
}
