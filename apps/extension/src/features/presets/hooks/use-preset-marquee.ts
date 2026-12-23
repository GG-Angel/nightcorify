import { millisecondsPerSecond } from '@nightcorify/formats/lib/units';
import { type RefObject, useEffect, useRef } from 'react';

const scrollPixelsPerSecond = 25;
const pauseMs = 3000;
const fadeWidthPx = 12;
const maxFadeTravelFraction = 0.5;
const fadeRightProperty = '--fade-right';
const fade = `${fadeWidthPx}px`;
const noFade = '0px';

const fadeEdges = (left: string, right: string, offset: number) => ({
  '--fade-left': left,
  [fadeRightProperty]: right,
  offset,
});

function animateMarquee(text: HTMLElement, frame: HTMLElement, overflow: number) {
  const duration = (overflow / scrollPixelsPerSecond) * millisecondsPerSecond + pauseMs;
  const hold = pauseMs / 2 / duration;
  const fadeTurn = hold + (1 - 2 * hold) * Math.min(fadeWidthPx / overflow, maxFadeTravelFraction);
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
        fadeEdges(noFade, fade, 0),
        fadeEdges(noFade, fade, hold),
        fadeEdges(fade, fade, fadeTurn),
        fadeEdges(fade, fade, 1 - fadeTurn),
        fadeEdges(fade, noFade, 1 - hold),
        fadeEdges(fade, noFade, 1),
      ],
      timing,
    ),
  ];
}

export interface PresetMarquee {
  textRef: RefObject<HTMLSpanElement | null>;
  frameRef: RefObject<HTMLSpanElement | null>;
}

export function usePresetMarquee(): PresetMarquee {
  const textRef = useRef<HTMLSpanElement>(null);
  const frameRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const text = textRef.current;
    const frame = frameRef.current;
    if (!text || !frame) {
      return;
    }

    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    let animations: Animation[] = [];

    function cancel() {
      for (const animation of animations) {
        animation.cancel();
      }

      animations = [];
    }

    const update = () => {
      const overflow = text.offsetWidth - frame.clientWidth;
      cancel();
      frame.style.setProperty(fadeRightProperty, overflow > 0 ? fade : noFade);
      if (overflow > 0 && !reducedMotion.matches) {
        animations = animateMarquee(text, frame, overflow);
      }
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
